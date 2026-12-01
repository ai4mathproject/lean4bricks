// A classic worker is required by this Emscripten release and its pthread helpers.
const assets = new URL('../assets/', self.location.href);
let engine;
let queue = Promise.resolve();
function onProgress(message, detail) {
  detail ??= {phase: message.startsWith('正在导入 Lean 模块') ? 'imports' : 'engine'};
  self.postMessage({type: 'progress', message, detail});
}

async function unzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function initialize() {
  const [{bootEngine}, {digest, fetchOptionalPack, withCoursePacks}, {createAssetReader},
    {glueAsset, wasmAsset, layerAsset, packAssets, runtimeTotals}] = await Promise.all([
    import('./engine.mjs'), import('./course-packs.mjs'), import('./asset-cache.mjs'), import('./asset-manifest.mjs'),
  ]);
  const status = {phase: 'assets', networkBytes: 0, fetchedBytes: 0, cachedBytes: 0, ...runtimeTotals};
  const controller = new AbortController();
  let lastReport = -Infinity;
  const read = createAssetReader({
    baseURL: assets, signal: controller.signal,
    onBytes({networkBytes = 0, fetchedBytes = 0, cachedBytes = 0}) {
      status.networkBytes += networkBytes;
      status.fetchedBytes += fetchedBytes;
      status.cachedBytes += cachedBytes;
      const loaded = status.networkBytes + status.fetchedBytes + status.cachedBytes;
      if (performance.now() - lastReport >= 200 || loaded === status.totalBytes) {
        lastReport = performance.now();
        onProgress('正在读取 Lean 和基础库…', {...status});
      }
    }
  });

  onProgress('正在读取 Lean 和基础库…', {...status});
  let wasm, manifest, files;
  try {
    // The pinned catalog gives the pack names without waiting for the manifest.
    [wasm, manifest, files] = await Promise.all([
      read(wasmAsset).then(unzip),
      read(layerAsset).then(bytes => JSON.parse(new TextDecoder().decode(bytes))),
      Promise.all(packAssets.map(async asset => [asset.path, await read(asset)])),
    ]);
  } catch (error) {
    controller.abort();
    throw error;
  }
  onProgress('正在准备 Lean 运行时…', {phase: 'engine'});
  const compressed = new Map(files);
  files = null;
  const wasmLocation = URL.createObjectURL(new Blob([wasm], {type: 'application/wasm'}));
  const wasmHash = digest(wasm).catch(() => null);
  // The pthread helpers must import the same Emscripten glue as their owner.
  const glueUrl = new URL(glueAsset.path, assets);
  glueUrl.searchParams.set('sha256', glueAsset.sha256);
  const glueLocation = glueUrl.href;
  try {
    const engine = await bootEngine({
      manifest, wasmLocation, glueLocation, onProgress,
      unpack: file => {
        const path = 'core-lib/' + file;
        const bytes = compressed.get(path);
        if (!bytes) throw new Error('损坏的 Lean 库文件：' + file);
        compressed.delete(path);
        return unzip(bytes);
      },
      loadGlue: module => { self.Module = module; importScripts(glueLocation); }
    });
    return withCoursePacks(engine, {
      wasmHash, onProgress,
      readPack: pack => fetchOptionalPack(new URL('../packs/' + pack.name + '.pack.gz', self.location.href)),
    });
  } finally { URL.revokeObjectURL(wasmLocation); }
}

self.onmessage = ({data}) => {
  queue = queue.then(async () => {
    let operation = 'initialize';
    try {
      engine ??= initialize();
      const check = await engine;
      operation = 'lean_wasm_compile';
      const result = await check(data.source, data);
      self.postMessage({type: 'result', id: data.id, result});
    } catch (error) {
      const message = error?.name === 'RangeError' && /stack/i.test(error.message)
        ? operation + '\n' + String(error.stack || error).split('\n').slice(0, 9).join('\n')
        : String(error?.message || error);
      self.postMessage({type: 'fatal', message});
    }
  });
};
