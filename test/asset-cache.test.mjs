import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createAssetReader } from '../runtime/asset-cache.mjs';
import { glueAsset, layerAsset, packAssets, runtimeAssets, runtimeTotals, wasmAsset } from '../runtime/asset-manifest.mjs';
import { runtimeMessage } from '../runtime/status.mjs';
import { activeLocale, configureUI } from '../i18n/ui.js';

const url = new URL('https://example.test/number-game/assets/');
const content = Uint8Array.of(10, 20, 30);
const altered = Uint8Array.of(31, 20, 10);
function descriptor(data) {
  return {
    path: 'core-lib/a.pack',
    bytes: data.byteLength,
    sha256: createHash('sha256').update(data).digest('hex'),
  };
}
const asset = descriptor(content);

function memoryStorage(rejectAt) {
  const entries = new Map();
  function allow(operation) {
    if (operation === rejectAt) throw new Error('storage unavailable');
  }
  return {
    entries,
    async open(name) {
      allow('open');
      const keyOf = input => name + ' ' + String(input instanceof Request ? input.url : input);
      return {
        async match(key) {
          allow('match');
          return entries.get(keyOf(key))?.clone();
        },
        async put(key, response) {
          allow('put');
          entries.set(keyOf(key), response.clone());
        },
        async delete(key) { return entries.delete(keyOf(key)); },
      };
    },
  };
}

function reader(store, fetchAsset, baseURL = url) {
  const bytes = {networkBytes: 0, cachedBytes: 0};
  const read = createAssetReader({
    baseURL, cacheStorage: store, fetchAsset,
    onBytes(delta) {
      bytes.networkBytes += delta.networkBytes || 0;
      bytes.cachedBytes += delta.cachedBytes || 0;
    },
  });
  return {read, bytes};
}

test('a cold download is verified and a separate reader can reuse it offline', async () => {
  const store = memoryStorage();
  const cold = reader(store, async input => {
    assert.equal(new URL(input instanceof Request ? input.url : input).pathname,
      '/number-game/assets/core-lib/a.pack');
    return new Response(content);
  });
  assert.deepEqual(await cold.read(asset), content);
  assert.deepEqual(cold.bytes, {networkBytes: content.length, cachedBytes: 0});
  assert.equal(store.entries.size, 1);

  const offline = async () => { throw new Error('offline'); };
  for (const baseURL of [url, new URL('https://example.test/logic-game/assets/')]) {
    const hot = reader(store, offline, baseURL);
    assert.deepEqual(await hot.read(asset), content);
    assert.deepEqual(hot.bytes, {networkBytes: 0, cachedBytes: content.length});
  }
});

test('a corrupted cached asset is replaced using the network', async () => {
  const store = memoryStorage();
  const fromNetwork = async () => new Response(content);
  await reader(store, fromNetwork).read(asset);
  const [key] = store.entries.keys();
  store.entries.set(key, new Response(altered));
  const repaired = reader(store, fromNetwork);
  assert.deepEqual(await repaired.read(asset), content);
  assert.deepEqual(repaired.bytes, {networkBytes: content.length, cachedBytes: 0});

  const hot = reader(store, async () => { throw new Error('offline'); });
  assert.deepEqual(await hot.read(asset), content);
  assert.equal(hot.bytes.cachedBytes, content.length);
});

test('incorrect hash, truncated body, and failed HTTP responses never enter the cache', async () => {
  for (const response of [
    new Response(altered),
    new Response(content.slice(1)),
    new Response(Uint8Array.of(...content, 0)),
    new Response(content, {status: 404}),
  ]) {
    const store = memoryStorage();
    const client = reader(store, async () => response);
    await assert.rejects(client.read(asset));
    assert.equal(store.entries.size, 0);
  }
});

test('a new pinned hash for the same logical path cannot reuse stale bytes', async () => {
  const store = memoryStorage();
  await reader(store, async () => new Response(content)).read(asset);
  const next = reader(store, async () => new Response(altered));
  assert.deepEqual(await next.read(descriptor(altered)), altered);
  assert.deepEqual(next.bytes, {networkBytes: altered.length, cachedBytes: 0});
  const previous = reader(store, async () => { throw new Error('offline'); });
  assert.deepEqual(await previous.read(asset), content);
  assert.equal(previous.bytes.cachedBytes, content.length);
});

test('unavailable storage and open, read, or quota failures preserve integrity checks', async () => {
  for (const store of [null, memoryStorage('open'), memoryStorage('match'), memoryStorage('put')]) {
    const invalid = reader(store, async () => new Response(altered));
    await assert.rejects(invalid.read(asset));
    const valid = reader(store, async () => new Response(content));
    assert.deepEqual(await valid.read(asset), content);
    assert.deepEqual(valid.bytes, {networkBytes: content.length, cachedBytes: 0});
  }
});

test('the persistent cache progress total covers the compiler, manifest, and five Init packs', () => {
  const cachedPaths = [wasmAsset, layerAsset, ...packAssets].map(item => item.path);
  assert.equal(new Set(cachedPaths).size, 7);
  assert.equal(glueAsset.path, 'lean.js');
  assert.ok(!cachedPaths.includes(glueAsset.path));
  const sum = items => items.reduce((total, item) => total + item.bytes, 0);
  assert.equal(runtimeTotals.totalBytes, 49_834_056);
  assert.equal(runtimeTotals.totalBytes, sum(runtimeAssets) - glueAsset.bytes);
  assert.equal(runtimeTotals.wasmBytes, wasmAsset.bytes);
  assert.equal(runtimeTotals.libraryBytes, sum([layerAsset, ...packAssets]));
  assert.equal(runtimeTotals.totalBytes, runtimeTotals.wasmBytes + runtimeTotals.libraryBytes);
});

test('Chinese and English distinguish a fully cached startup from a partial download', () => {
  const original = activeLocale();
  const allCached = {phase: 'assets', networkBytes: 0, cachedBytes: 3 * 1048576, totalBytes: 3 * 1048576};
  const mixed = {...allCached, networkBytes: 1048576, cachedBytes: 2 * 1048576};
  try {
    configureUI('zh');
    assert.equal(runtimeMessage('', allCached), '已从本地缓存读取 3.0 / 3.0 MiB');
    assert.equal(runtimeMessage('', mixed), '已下载 1.0 MiB，已从本地缓存读取 2.0 MiB，共 3.0 MiB');
    configureUI('en');
    assert.equal(runtimeMessage('', allCached), 'Read from local cache: 3.0 / 3.0 MiB');
    assert.equal(runtimeMessage('', mixed), 'Downloaded 1.0 MiB, read 2.0 MiB from local cache, 3.0 MiB total');
  } finally { configureUI(original); }
});
