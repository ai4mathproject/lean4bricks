import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { levels } from '../course/levels.js';
import { proofDocument } from '../proof.js';
import { catalog } from '../packs/catalog.mjs';
import { courseClient, coursePack, fetchOptionalPack, withCoursePacks } from '../runtime/course-packs.mjs';

const level = levels.find(l => l.id === 'power-9');
const document = proofDocument(level, 'skip');
const metadata = {levelId: level.id, trustedPreludeLength: level.prelude.length};

function probe(readPack, wasmHash = catalog.wasmHash) {
  let source, mounted = 0;
  const progress = [];
  function base(input) { source = input; return {ok: true, diagnostics: []}; }
  base.installFiles = (bytes, entries) => {
    assert.equal(entries.reduce((sum, e) => sum + e.bytes, 0), bytes.length);
    mounted++;
  };
  return {run: withCoursePacks(base, {wasmHash, readPack, onProgress: msg => progress.push(msg)}),
    source: () => source, mounted: () => mounted, progress};
}
const readLocal = pack => readFile(new URL('../packs/' + pack.name + '.pack.gz', import.meta.url));

test('only a matching trusted course prefix is imported, preserving diagnostic lines and goal source', async () => {
  const p = probe(readLocal);
  const result = await p.run(document.source, metadata);
  assert.equal(result.precompiled, coursePack(level.id).name);
  assert.match(p.source(), /^import BrickGoalTrace\nimport BrickPrefix/);
  assert.equal(p.source().split('\n').length, document.source.split('\n').length);
  assert.equal(p.source().slice(p.source().indexOf('theorem brickChallenge')),
    document.source.slice(document.source.indexOf('theorem brickChallenge')));
  await p.run(document.source, metadata);
  assert.equal(p.mounted(), 1);
  for (const options of [undefined, {...metadata, trustedPreludeLength: 3}, {...metadata, levelId: 'external-1'}]) {
    assert.equal((await p.run(document.source, options)).precompiled, undefined);
    assert.equal(p.source(), document.source);
  }
  const changed = '-- differing prelude\n' + document.source;
  await p.run(changed, metadata);
  assert.equal(p.source(), changed);
});

test('missing, corrupted and toolchain-incompatible packs use unchanged Lean source', async () => {
  const variants = [probe(async () => { throw Error('offline'); }),
    probe(async () => new Uint8Array([7])), probe(readLocal, 'different compiler')];
  for (const p of variants) {
    assert.equal((await p.run(document.source, metadata)).precompiled, undefined);
    assert.equal(p.mounted(), 0);
    assert.equal(p.source(), document.source);
    assert.equal(p.progress.length, 1);
  }
});

test('a worker is never asked to import two optimized environments', async () => {
  const workers = [];
  const client = courseClient(() => {
    const worker = {busy: false, disposed: false, options: [],
      check(_s, options) { this.options.push(options); }, dispose() { this.disposed = true; }};
    workers.push(worker); return worker;
  });
  const math = {levelId: 'power-1'}, logic = {levelId: 'logic-and-intro-1'};
  client.check('', math);
  client.check('', {levelId:'power-10'});
  assert.equal(workers.length, 1);
  workers[0].busy = true;
  client.check('', logic);
  assert.equal(workers[0].options.at(-1).levelId, undefined);
  workers[0].busy = false;
  client.check('', logic);
  assert.equal(workers.length, 2);
  assert.ok(workers[0].disposed);
  assert.equal(workers[1].options[0].levelId, logic.levelId);
  client.dispose();
  assert.ok(workers[1].disposed);
});

test('a hanging optional HTTP response body falls back to source without restarting Lean', async () => {
  let requests = 0;
  const server = createServer((_req, res) => {
    requests++;
    res.writeHead(200, {'Content-Length': '100'});
    res.write('partial');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/stalled';
    const p = probe(() => fetchOptionalPack(url, 150));
    await p.run(document.source, metadata);
    await p.run(document.source, metadata);
    assert.equal(requests, 1);
    assert.equal(p.mounted(), 0);
    assert.equal(p.progress.length, 1);
    assert.equal(p.source(), document.source);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
