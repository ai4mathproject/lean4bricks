// Compile the internal observation macro with exactly the Wasm used by players.
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, writeFile, copyFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync, gunzipSync} from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = await mkdtemp(join(tmpdir(), 'brick-trace-'));
const name = 'BrickGoalTrace';
try {
  await copyFile(join(root, 'assets/lean.js'), join(dir, 'lean.cjs'));
  await writeFile(join(dir, 'lean.wasm'), gunzipSync(await readFile(join(root, 'assets/lean.wasm.gz'))));
  await copyFile(join(root, 'runtime/lean', name + '.lean'), join(dir, name + '.lean'));
  execFileSync(process.execPath, [join(root,'scripts/build-packs.mjs'),'--compile',dir,name], {stdio:'inherit'});
  const entries = [], parts = [];
  let offset = 0;
  for (const suffix of ['.olean','.ir','.ir.sig']) {
    const path = name + suffix;
    const bytes = await readFile(join(dir,path));
    entries.push({path,offset,bytes:bytes.length});
    offset += bytes.length;
    parts.push(bytes);
  }
  const gzip = gzipSync(Buffer.concat(parts),{level:9}).toString('base64');
  await writeFile(join(root, 'runtime/trace-module.mjs'), '// Generated with scripts/build-trace-pack.mjs\nexport const tracePack = ' +
    JSON.stringify({entries,gzip}) + ';\n');
} finally { await rm(dir,{recursive:true,force:true}); }
