// Run the production Wasm and Init in an isolated Node worker; no native Lean installation.
import {Worker} from 'node:worker_threads';
import {mkdtemp, copyFile, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {connectChecker} from '../runtime/lean.mjs';
import {courseClient, digest} from '../runtime/course-packs.mjs';

export async function createNodeChecker({stackSizeMb} = {}) {
  if (Number(process.versions.node.split('.')[0]) < 24) {
    throw new Error('本地 Lean Wasm 验证需要 Node.js 24 或更新版本，当前为 ' + process.version
      + '。请切换 Node 版本后重新运行测试。静态网页可以照常提供服务。');
  }
  const assets = fileURLToPath(new URL('../assets/', import.meta.url));
  const scratch = await mkdtemp(join(tmpdir(), 'brick-lean-'));
  try {
    await copyFile(join(assets, 'lean.js'), join(scratch, 'lean.cjs'));
    const wasm = gunzipSync(await readFile(join(assets, 'lean.wasm.gz')));
    await writeFile(join(scratch, 'lean.wasm'), wasm);
    const wasmHash = await digest(wasm);
    const pendingExits = new Set();
    let closed = false;
    const client = courseClient(() => {
      if (closed) throw new Error('Lean checker 已关闭');
      const worker = new Worker(new URL('./lean-node-worker.mjs', import.meta.url), {
        workerData: {assets, scratch, wasmHash}, execArgv: [],
        ...(stackSizeMb === undefined ? {} : {resourceLimits:{stackSizeMb}})
      });
      const exit = new Promise(resolve => worker.once('exit', resolve));
      pendingExits.add(exit);
      exit.then(() => pendingExits.delete(exit));
      return connectChecker(worker);
    });
    return {check: client.check, async dispose() {
      closed = true;
      client.dispose();
      await Promise.all(pendingExits);
      await rm(scratch, {recursive:true, force:true});
    }};
  } catch (error) {
    await rm(scratch, {recursive:true, force:true});
    throw error;
  }
}
