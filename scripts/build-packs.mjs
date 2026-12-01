// Rebuild the trusted shared prefixes using precisely the browser's 32-bit compiler.
// Child processes isolate the Emscripten CLI and release all of its pthreads.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, mkdtemp, rm, copyFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { compileFunction } from 'node:vm';
import { createRequire } from 'node:module';

const script = fileURLToPath(import.meta.url);
const game = fileURLToPath(new URL('../', import.meta.url));
const assets = join(game, 'assets');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

async function compileModule(scratch, name) {
  const glue = join(scratch, 'lean.cjs');
  const input = await readFile(join(scratch, name + '.lean'), 'utf8');
  const manifest = JSON.parse(await readFile(join(assets, 'core-layer.json'), 'utf8'));
  const runtime = {
    noInitialRun: true, INITIAL_MEMORY: 512 * 1024 * 1024,
    mainScriptUrlOrBlob: glue, locateFile: file => join(scratch, file),
    print: console.log, printErr: message => { if (!String(message).startsWith('[DEBUG:')) console.error(message); },
    preRun: [() => {
      const { FS } = runtime;
      runtime.ENV.LEAN_PATH = '/lib/lean';
      for (const folder of [process.cwd(), '/bin', '/workspace']) FS.mkdirTree(folder);
      for (const pack of manifest.packs) {
        const data = gunzipSync(readFileSync(join(assets, 'core-lib', pack.file)));
        for (const entry of pack.entries) {
          const file = '/lib/lean/' + entry.path;
          FS.mkdirTree(dirname(file));
          FS.writeFile(file, data.subarray(entry.offset, entry.offset + entry.bytes));
        }
      }
      FS.writeFile('/workspace/' + name + '.lean', input);
    }],
    onRuntimeInitialized() {
      setImmediate(async () => {
        try {
          runtime._emscripten_runtime_keepalive_push?.();
          const base = '/workspace/' + name;
          if (runtime.callMain(['-j1', '-R', '/workspace', '-o', base + '.olean', base + '.lean']) !== 0) {
            throw new Error('Lean refused ' + name);
          }
          // Only these exported artifacts are needed at play time.
          for (const suffix of ['.olean', '.ir', '.ir.sig']) {
            await writeFile(join(scratch, name + suffix), runtime.FS.readFile(base + suffix));
          }
          process.exit(0);
        } catch (error) { console.error(error); process.exit(1); }
      });
    },
  };
  const load = compileFunction('Module = configured;\n' + await readFile(glue, 'utf8'),
    ['configured','require','module','__filename','__dirname'], { filename: glue });
  load(runtime, createRequire(glue), { exports: {} }, '/bin/lean.wasm', scratch);
}

async function run(args) {
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error('Compiler exited with ' + code)));
  });
}

async function build() {
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Building Wasm packs requires Node 24+.');
  await run([join(game, 'scripts/fetch-runtime.mjs')]);
  const { levels } = await import('../course/levels.js');
  const targets = ['tutorial-1', 'tutorial-2', 'tutorial-3', 'tutorial-5', 'tutorial-8', 'addition-1', 'multiplication-1', 'power-1', 'implication-1',
    'less-or-equal-1', 'advanced-multiplication-1', 'logic-and-intro-1'];
  const scratch = await mkdtemp(join(tmpdir(), 'lean-game-packs-'));
  const out = process.argv[2] === '--out' ? resolve(process.argv[3]) : join(game, 'packs');
  try {
    const wasm = gunzipSync(await readFile(join(assets, 'lean.wasm.gz')));
    await mkdir(out, { recursive: true });
    await copyFile(join(assets, 'lean.js'), join(scratch, 'lean.cjs'));
    await writeFile(join(scratch, 'lean.wasm'), wasm);
    const candidates = targets.map(id => {
      const prefix = levels.find(level => level.id === id)?.prelude;
      if (!prefix) throw new Error('Missing trusted source for ' + id);
      const prefixHash = sha(prefix);
      const name = 'BrickPrefix' + prefixHash.slice(0, 16);
      const scope = id.startsWith('logic-') ? [
        'set_option tactic.hygienic false', 'open GameLogic',
        'local infixl:85 " ≫ " => fun a b => Function.comp b a',
      ] : ['local notation "ℕ" => MyNat', 'open MyNat'];
      const scopeCommands = prefix.split('\n').filter(line =>
        /^(?:local |variable |set_option |attribute \[local)/.test(line)
        || (line.startsWith('open ') && !line.endsWith(' in')));
      if (JSON.stringify(scopeCommands) !== JSON.stringify(scope)) {
        throw new Error('Review local scope before exporting updated course ' + id);
      }
      return {prefix, prefixHash, name, scope, worlds: new Set(), levelIds: new Set()};
    }).sort((a, b) => b.prefix.length - a.prefix.length);
    for (const level of levels) {
      const match = candidates.find(c => level.prelude === c.prefix || level.prelude.startsWith(c.prefix + '\n'));
      if (!match) continue;
      if (level.id.startsWith('tutorial-')) match.levelIds.add(level.id);
      else match.worlds.add(level.id.replace(/-\d+$/, ''));
    }
    async function buildOne(candidate) {
      const {prefix, name, prefixHash, scope, worlds, levelIds} = candidate;
      await writeFile(join(scratch, name + '.lean'), 'module\n@[expose] public section\n' + prefix + '\nend\n');
      console.log('Building', name, [...worlds].join(', '));
      await run([script, '--compile', scratch, name]);
      const parts = [];
      const entries = [];
      let offset = 0;
      for (const ext of ['.olean', '.ir', '.ir.sig']) {
        const path = name + ext;
        const bytes = await readFile(join(scratch, path));
        entries.push({path, offset, bytes: bytes.length});
        offset += bytes.length;
        parts.push(bytes);
      }
      const zipped = gzipSync(Buffer.concat(parts), { level: 9 });
      await writeFile(join(out, name + '.pack.gz'), zipped);
      return {name, worlds: [...worlds], ...(levelIds.size ? {levelIds:[...levelIds]} : {}), prefixLength: prefix.length, prefixHash, scope,
        entries, compressedHash: sha(zipped)};
    }
    const results = [];
    // A compiler loads a complete Wasm runtime. Bound build-time memory use.
    for (let i = 0; i < candidates.length; i += 2) {
      results.push(...await Promise.all(candidates.slice(i, i + 2).map(buildOne)));
    }
    const catalog = {wasmHash: sha(wasm), packs: results};
    await writeFile(join(out, 'catalog.mjs'), '// Generated by scripts/build-packs.mjs\nexport const catalog = '
      + JSON.stringify(catalog, null, 2) + ';\n');
    console.log('Built', results.length, 'trusted course packs.');
  } finally { await rm(scratch, {recursive: true, force: true}); }
}

if (process.argv[2] === '--compile') await compileModule(process.argv[3], process.argv[4]);
else await build();
