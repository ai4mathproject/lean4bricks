// Recognized binaries are shared by games on this origin. Content addressing also
// keeps a running old game compatible when a new deployment updates its assets.
const cacheName = 'lean4bricks-runtime-content-v1';
class StaleAssetResponse extends Error {}

async function openCache(storage) {
  try { return await (storage === undefined ? globalThis.caches : storage)?.open(cacheName); }
  catch { return null; } // Some private browsing/storage policies disable CacheStorage.
}

async function verifiedBytes(response, asset, onChunk) {
  if (!response.ok || !response.body) {
    const message = '缺少 Lean 资源 ' + asset.path + ' (' + response.status + ')';
    // A temporary 404 or 410 during deployment can persist in the HTTP cache.
    if (response.ok || response.status === 404 || response.status === 410) throw new StaleAssetResponse(message);
    throw new Error(message);
  }
  const bytes = new Uint8Array(asset.bytes);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.length) {
        // A cloned response may have an unread sibling. Its stream can delay
        // cancellation until that sibling finishes, even though our data is invalid.
        reader.cancel().catch(() => {});
        throw new StaleAssetResponse('Lean 资源大小不匹配：' + asset.path);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
      onChunk?.(value.byteLength);
    }
  } finally { reader.releaseLock(); }
  if (offset !== bytes.length) throw new StaleAssetResponse('Lean 资源大小不匹配：' + asset.path);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
  if (hex !== asset.sha256) throw new StaleAssetResponse('Lean 资源校验失败：' + asset.path);
  return bytes;
}

function browserLocks() {
  try { return globalThis.navigator?.locks; } catch { return null; }
}

export function createAssetReader({baseURL, cacheStorage, fetchAsset = fetch, onBytes, signal, lockManager = browserLocks()}) {
  const opened = openCache(cacheStorage);
  async function cached(cache, key, asset) {
    if (!cache) return null;
    let bytes;
    try {
      const hit = await cache.match(key);
      if (!hit) return null;
      bytes = await verifiedBytes(hit, asset);
    } catch {
      return null;
    }
    onBytes?.({networkBytes: 0, cachedBytes: bytes.length, fetchedBytes: 0});
    return bytes;
  }
  async function load(cache, key, asset) {
    signal?.throwIfAborted();
    const url = new URL(asset.path, baseURL);
    url.searchParams.set('sha256', asset.sha256);
    let bytes;
    let received = 0;
    try {
      // The URL identifies immutable bytes. A browser HTTP-cache hit takes
      // the same fetch path as a download, including inside a service worker.
      const response = await fetchAsset(url, {cache: 'force-cache', signal});
      bytes = await verifiedBytes(response, asset, count => {
        received += count;
        onBytes?.({networkBytes: 0, cachedBytes: 0, fetchedBytes: count});
      });
    } catch (error) {
      if (!(error instanceof StaleAssetResponse)) throw error;
      signal?.throwIfAborted();
      // Discard this attempt's progress. Reload bypasses the bad HTTP entry
      // and lets the browser replace it with the response for the same URL.
      if (received) onBytes?.({networkBytes: 0, cachedBytes: 0, fetchedBytes: -received});
      const response = await fetchAsset(url, {cache: 'reload', signal});
      bytes = await verifiedBytes(response, asset, count =>
        onBytes?.({networkBytes: count, cachedBytes: 0, fetchedBytes: 0}));
    }
    if (cache) {
      try { await cache.put(key, new Response(bytes)); }
      catch { /* A full or unwritable cache must still allow this session to play. */ }
    }
    return bytes;
  }
  return async asset => {
    const cache = await opened;
    const key = new URL('/.lean4bricks/content/' + asset.sha256, baseURL).href;
    signal?.throwIfAborted();
    const hit = await cached(cache, key, asset);
    if (hit) return hit;
    if (lockManager?.request) {
      let entered = false;
      try {
        return await lockManager.request(cacheName + ':' + asset.sha256, {mode: 'exclusive', signal}, async () => {
          entered = true;
          signal?.throwIfAborted();
          return await cached(cache, key, asset) ?? await load(cache, key, asset);
        });
      } catch (error) {
        // A denied lock can fall back. A failed fetch from inside a granted
        // lock has already run and must not be repeated by this fallback.
        if (entered || signal?.aborted) throw error;
      }
    }
    return load(cache, key, asset);
  };
}
