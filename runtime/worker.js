// A classic worker is required by this Emscripten release and its pthread helpers.
const assets = new URL('../assets/', self.location.href);
let engine;
let queue = Promise.resolve();
let receivedBytes = 0;
let lastReport = -Infinity;
let reportedBytes = 0;

function onProgress(message) {
  self.postMessage({type: 'progress', message});
}

function reportBytes(force = false) {
  if (receivedBytes === reportedBytes || (!force && performance.now() - lastReport < 500)) return;
  lastReport = performance.now();
  reportedBytes = receivedBytes;
  const size = receivedBytes < 1048576 ? Math.ceil(receivedBytes / 1024) + ' KiB'
    : (receivedBytes / 1048576).toFixed(1) + ' MiB';
  onProgress('正在读取 Lean 资源：' + size);
}

async function getAsset(name) {
  const response = await fetch(new URL(name, assets));
  if (!response.ok) throw new Error('缺少 Lean 资源 ' + name + ' (' + response.status + ')');
  // Count actual bytes read even when the host has no Content-Length header.
  const stream = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      receivedBytes += chunk.byteLength;
      reportBytes();
      controller.enqueue(chunk);
    },
    flush() { reportBytes(true); }
  }));
  return new Response(stream);
}

async function unzip(name) {
  const response = await getAsset(name);
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function initialize() {
  const [{bootEngine}, {digest, fetchOptionalPack, withCoursePacks}] = await Promise.all([
    import('./engine.mjs'), import('./course-packs.mjs'),
  ]);
  onProgress('正在读取 Lean 和基础库…');
  const [wasm, manifest] = await Promise.all([
    unzip('lean.wasm.gz'), getAsset('core-layer.json').then(response => response.json())
  ]);
  const wasmLocation = URL.createObjectURL(new Blob([wasm], {type: 'application/wasm'}));
  const wasmHash = digest(wasm).catch(() => null);
  const glueLocation = new URL('lean.js', assets).href;
  try {
    const engine = await bootEngine({
      manifest, wasmLocation, glueLocation, onProgress,
      unpack: file => unzip('core-lib/' + file),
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
    try {
      engine ??= initialize();
      const check = await engine;
      const result = await check(data.source, data);
      self.postMessage({type: 'result', id: data.id, result});
    } catch (error) {
      self.postMessage({type: 'fatal', message: String(error?.message || error)});
    }
  });
};
