import {parentPort, workerData} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {compileFunction} from 'node:vm';
import {createRequire} from 'node:module';
import {bootEngine} from '../runtime/engine.mjs';
import {withCoursePacks} from '../runtime/course-packs.mjs';

const {scratch, assets} = workerData;
const glueLocation = join(scratch, 'lean.cjs');
const [glue, manifestText] = await Promise.all([
  readFile(glueLocation, 'utf8'), readFile(join(assets, 'core-layer.json'), 'utf8')
]);
const load = compileFunction('Module = configured;\n' + glue,
  ['configured', 'require', 'module', '__filename', '__dirname'], {filename: glueLocation});
const engine = await bootEngine({
  manifest: JSON.parse(manifestText), wasmLocation: join(scratch, 'lean.wasm'), glueLocation,
  unpack: async file => gunzipSync(await readFile(join(assets, 'core-lib', file))),
  loadGlue: module => load(module, createRequire(glueLocation), {exports:{}}, '/bin/lean.wasm', scratch),
  onProgress: message => parentPort.postMessage({type:'progress', message})
});
const check = withCoursePacks(engine, {
  wasmHash: workerData.wasmHash,
  readPack: pack => readFile(new URL('../packs/' + pack.name + '.pack.gz', import.meta.url)),
  onProgress: message => parentPort.postMessage({type:'progress', message}),
});
let queue = Promise.resolve();
parentPort.on('message', data => {
  queue = queue.then(async () => {
    try { parentPort.postMessage({type:'result', id:data.id, result:await check(data.source, data)}); }
    catch (error) { parentPort.postMessage({type:'fatal', message:String(error?.message || error)}); }
  });
});
