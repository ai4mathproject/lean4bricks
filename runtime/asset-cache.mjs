// Recognized binaries are shared by games on this origin. Content addressing also
// keeps a running old game compatible when a new deployment updates its assets.
const cacheName = 'lean4bricks-runtime-content-v1';

async function openCache(storage) {
  try { return await (storage === undefined ? globalThis.caches : storage)?.open(cacheName); }
  catch { return null; } // Some private browsing/storage policies disable CacheStorage.
}

async function verifiedBytes(response, asset, onChunk) {
  if (!response.ok || !response.body) throw new Error('缺少 Lean 资源 ' + asset.path + ' (' + response.status + ')');
  const bytes = new Uint8Array(asset.bytes);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.length) {
        await reader.cancel();
        throw new Error('Lean 资源大小不匹配：' + asset.path);
      }
      bytes.set(value, offset);
      offset += value.byteLength;
      onChunk?.(value.byteLength);
    }
  } finally { reader.releaseLock(); }
  if (offset !== bytes.length) throw new Error('Lean 资源大小不匹配：' + asset.path);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
  if (hex !== asset.sha256) throw new Error('Lean 资源校验失败：' + asset.path);
  return bytes;
}

export function createAssetReader({baseURL, cacheStorage, fetchAsset = fetch, onBytes, signal}) {
  const opened = openCache(cacheStorage);
  return async asset => {
    const cache = await opened;
    const key = new URL('/.lean4bricks/content/' + asset.sha256, baseURL).href;
    if (cache) {
      try {
        const hit = await cache.match(key);
        if (hit) {
          const bytes = await verifiedBytes(hit, asset);
          onBytes?.({networkBytes: 0, cachedBytes: bytes.byteLength});
          return bytes;
        }
      } catch {
        // A failed read or a stale/corrupt cache record can be repaired from the origin.
      }
    }
    const url = new URL(asset.path, baseURL);
    url.searchParams.set('sha256', asset.sha256);
    const response = await fetchAsset(url, {cache: 'no-store', signal});
    const bytes = await verifiedBytes(response, asset, count => onBytes?.({networkBytes: count, cachedBytes: 0}));
    if (cache) {
      try { await cache.put(key, new Response(bytes)); }
      catch { /* A full or unwritable cache must still allow this session to play. */ }
    }
    return bytes;
  };
}
