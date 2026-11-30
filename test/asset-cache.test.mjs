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

function reader(store, fetchAsset, baseURL = url, options = {}) {
  const bytes = {networkBytes: 0, cachedBytes: 0, fetchedBytes: 0};
  const read = createAssetReader({
    baseURL, cacheStorage: store, fetchAsset, lockManager:null, ...options,
    onBytes(delta) {
      bytes.networkBytes += delta.networkBytes || 0;
      bytes.cachedBytes += delta.cachedBytes || 0;
      bytes.fetchedBytes += delta.fetchedBytes || 0;
    },
  });
  return {read, bytes};
}

// Model independent workers with one origin-wide lock queue per resource name.
function exclusiveLocks() {
  const queued = new Map();
  const names = [];
  return {
    names,
    async request(name, {signal, mode}, action) {
      assert.equal(mode, 'exclusive');
      names.push(name);
      const previous = queued.get(name) ?? Promise.resolve();
      const next = previous.then(() => { signal?.throwIfAborted(); return action(); });
      const tail = next.catch(() => {});
      queued.set(name, tail);
      try { return await next; }
      finally { if (queued.get(name) === tail) queued.delete(name); }
    },
  };
}

test('a cold download is verified and a separate reader can reuse it offline', async () => {
  const store = memoryStorage();
  const cold = reader(store, async input => {
    assert.equal(new URL(input instanceof Request ? input.url : input).pathname,
      '/number-game/assets/core-lib/a.pack');
    return new Response(content);
  });
  assert.deepEqual(await cold.read(asset), content);
  assert.deepEqual(cold.bytes, {networkBytes: 0, cachedBytes: 0, fetchedBytes: content.length});
  assert.equal(store.entries.size, 1);

  const offline = async () => { throw new Error('offline'); };
  for (const baseURL of [url, new URL('https://example.test/logic-game/assets/')]) {
    const hot = reader(store, offline, baseURL);
    assert.deepEqual(await hot.read(asset), content);
    assert.deepEqual(hot.bytes, {networkBytes: 0, cachedBytes: content.length, fetchedBytes:0});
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
  assert.deepEqual(repaired.bytes, {networkBytes: 0, cachedBytes: 0, fetchedBytes: content.length});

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
    const client = reader(store, async () => response.clone());
    await assert.rejects(client.read(asset));
    assert.equal(store.entries.size, 0);
  }
});

test('a new pinned hash for the same logical path cannot reuse stale bytes', async () => {
  const store = memoryStorage();
  await reader(store, async () => new Response(content)).read(asset);
  const next = reader(store, async () => new Response(altered));
  assert.deepEqual(await next.read(descriptor(altered)), altered);
  assert.deepEqual(next.bytes, {networkBytes: 0, cachedBytes: 0, fetchedBytes: altered.length});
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
    assert.deepEqual(valid.bytes, {networkBytes: 0, cachedBytes: 0, fetchedBytes: content.length});
  }
});

test('fresh readers reuse the immutable HTTP URL when CacheStorage is unavailable or full', async () => {
  for (const store of [null, memoryStorage('open'), memoryStorage('match'), memoryStorage('put')]) {
    const httpCache = new Map();
    let online = true, transfers = 0;
    const get = async (input, {cache}) => {
      assert.equal(cache, 'force-cache');
      assert.equal(input.searchParams.get('sha256'), asset.sha256);
      if (!httpCache.has(input.href)) {
        assert.ok(online, 'reopening the same game offline must hit the HTTP cache');
        transfers++;
        httpCache.set(input.href, content);
      }
      return new Response(httpCache.get(input.href));
    };
    assert.deepEqual(await reader(store, get).read(asset), content);
    online = false;
    const reopened = reader(store, get);
    assert.deepEqual(await reopened.read(asset), content);
    assert.equal(transfers, 1);
    assert.deepEqual(reopened.bytes, {networkBytes:0, cachedBytes:0, fetchedBytes:content.length});
  }
});

test('corrupt HTTP entries trigger exactly one bypass and repair both caches', async () => {
  for (const damaged of [altered, content.slice(1), Uint8Array.of(...content, 0)]) {
    const store = memoryStorage();
    let httpEntry = damaged;
    const modes = [];
    const get = async (input, {cache}) => {
      assert.equal(input.searchParams.get('sha256'), asset.sha256);
      modes.push(cache);
      if (cache === 'reload') httpEntry = content;
      return new Response(httpEntry);
    };
    const repaired = reader(store, get);
    assert.deepEqual(await repaired.read(asset), content);
    assert.deepEqual(modes, ['force-cache','reload']);
    assert.deepEqual(repaired.bytes, {networkBytes:content.length, cachedBytes:0, fetchedBytes:0});
    assert.deepEqual(await reader(store, get).read(asset), content);
    assert.deepEqual(modes, ['force-cache','reload']);
    store.entries.clear();
    assert.deepEqual(await reader(store, get).read(asset), content);
    assert.deepEqual(modes, ['force-cache','reload','force-cache']);
  }
});

test('a cached missing file or empty response recovers after deployment; a server error is reported immediately', async () => {
  for (const status of [404, 410, 204, 500]) {
    const modes = [];
    const client = reader(memoryStorage(), async (input, {cache}) => {
      modes.push(cache);
      return cache === 'reload' ? new Response(content) : new Response(null, {status});
    });
    if (status === 500) {
      await assert.rejects(client.read(asset), /500/);
      assert.deepEqual(modes, ['force-cache']);
    } else {
      assert.deepEqual(await client.read(asset), content);
      assert.deepEqual(modes, ['force-cache', 'reload']);
    }
  }
});

test('identical concurrent cold reads share the fill and cache hits skip locking', async () => {
  const store = memoryStorage();
  const lockManager = exclusiveLocks();
  const fetching = Promise.withResolvers();
  const release = Promise.withResolvers();
  let fetches = 0;
  const get = async () => {
    fetches++;
    fetching.resolve();
    await release.promise;
    return new Response(content);
  };
  const first = reader(store, get, url, {lockManager});
  const second = reader(store, get, new URL('https://example.test/other-game/'), {lockManager});
  const pending = first.read(asset);
  await fetching.promise;
  const follower = second.read(asset);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(lockManager.names.length, 2);
  assert.equal(new Set(lockManager.names).size, 1);
  release.resolve();
  assert.deepEqual(await Promise.all([pending, follower]), [content, content]);
  assert.equal(fetches, 1);
  assert.equal(first.bytes.fetchedBytes, content.length);
  assert.equal(second.bytes.cachedBytes, content.length);
  assert.deepEqual(await first.read(asset), content);
  assert.equal(lockManager.names.length, 2);
});

test('different assets can fetch concurrently under independent locks', async () => {
  const store = memoryStorage();
  const lockManager = exclusiveLocks();
  const release = Promise.withResolvers();
  const payloads = new Map([content, altered].map(data => [descriptor(data).sha256,data]));
  let fetching = 0;
  const get = async input => {
    fetching++;
    await release.promise;
    return new Response(payloads.get(input.searchParams.get('sha256')));
  };
  const client = reader(store, get, url, {lockManager});
  const pending = [content, altered].map(data => client.read(descriptor(data)));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fetching, 2);
  assert.equal(new Set(lockManager.names).size, 2);
  release.resolve();
  assert.deepEqual(await Promise.all(pending), [content, altered]);
});

test('denied locks allow a normal read, while network failures within a lock are not retried', async () => {
  const store = memoryStorage();
  let fetches = 0;
  const lockManager = {async request() { throw new Error('lock denied'); }};
  const normal = reader(store, async () => { fetches++; return new Response(content); }, url, {lockManager});
  assert.deepEqual(await normal.read(asset), content);
  assert.equal(fetches, 1);
  const failed = reader(store, async () => { fetches++; throw new Error('offline'); }, url,
    {lockManager:exclusiveLocks()});
  await assert.rejects(failed.read(descriptor(altered)), /offline/);
  assert.equal(fetches, 2);
});

test('abort while awaiting a lock or fetch does not issue another HTTP request', async () => {
  const store = memoryStorage();
  const lockManager = exclusiveLocks();
  const release = Promise.withResolvers();
  let fetches = 0;
  const get = async () => { fetches++; await release.promise; return new Response(content); };
  const first = reader(store, get, url, {lockManager}).read(asset);
  const controller = new AbortController();
  const second = reader(store, get, url, {lockManager, signal:controller.signal}).read(asset);
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  release.resolve();
  await Promise.all([first, assert.rejects(second, {name:'AbortError'})]);
  assert.equal(fetches, 1);
  const duringFetch = new AbortController();
  const cancelledFetch = async () => {
    fetches++;
    duringFetch.abort();
    throw duringFetch.signal.reason;
  };
  const client = reader(null, cancelledFetch, url, {lockManager, signal:duringFetch.signal});
  await assert.rejects(client.read(asset), {name:'AbortError'});
  assert.equal(fetches, 2);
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
