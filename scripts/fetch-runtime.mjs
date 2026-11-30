// Reproducible core-only mirror. Running again verifies and reuses all valid files.
import {createHash, randomUUID} from 'node:crypto';
import {createReadStream, createWriteStream} from 'node:fs';
import {mkdir, rename, rm} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {spawn} from 'node:child_process';

const commit = 'a8aed095534e67061e2626b94e8e69193099091d';
const origin = 'https://raw.githubusercontent.com/live-codes/browser-lean/' + commit + '/public/lean-wasm/';
const directory = fileURLToPath(new URL('../assets/', import.meta.url));
const files = {
  'lean.js': '63aa7b004435f3d90cf19d7c3b3e3284726701ea06da8bc70b015125e1a38b24',
  'lean.wasm.gz': '83c64ce7a613b26463c46a1faae1e43cada4f01b3787365855dc6dc461f0fea5',
  'core-layer.json': 'ff5146fffcaf09db2693c57842fe9828213d70c715418571f5330e2063647910',
  'core-lib/artifacts-000.pack': '69822644e0f084c38262d2984f9fdbf21d00f402f8b3cb695d8608bae3a1c96f',
  'core-lib/artifacts-001.pack': '19cf2b5f4b9bd30331e6f874ad9dc04d63eb2eb2983de7711194d458862b6ae6',
  'core-lib/artifacts-002.pack': '4937966f81105b48c306a05d76937a3823a2ccfe8fa4fc657d4c261bec21bbf1',
  'core-lib/artifacts-003.pack': '6b2ea32efe4b89a6049c50507054c8ecb472a084f81029151d3ab14cf8a5cf2c',
  'core-lib/artifacts-004.pack': '49be717d1cc641abaa5688bd1a72a771548f2af9c27e0132f7886d04e4c8d4c6'
};
async function hash(path) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest('hex');
}
async function download(url, target) {
  const proxy = process.env.https_proxy || process.env.HTTPS_PROXY || process.env.all_proxy || process.env.ALL_PROXY;
  let directFailure;
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(proxy ? 60000 : 180000)});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
    return;
  } catch (error) { directFailure = error.cause?.code || error.message; }
  if (!proxy) throw new Error('direct download failed (' + directFailure +
    '). Check connectivity to raw.githubusercontent.com or set HTTPS_PROXY/ALL_PROXY and retry.');
  console.log('Direct download failed; retrying via the configured proxy: ' + new URL(url).pathname.split('/').pop());
  await new Promise((resolve, reject) => {
    const child = spawn('curl', [
      '--disable', '--fail', '--location', '--silent', '--connect-timeout', '15', '--max-time', '180',
      '--noproxy', '', '--output', target, '--', url
    ], {
      env: {...process.env, https_proxy: proxy, HTTPS_PROXY: proxy},
      stdio: 'ignore'
    });
    child.once('error', error => reject(new Error('proxy fallback needs curl (' + (error.code || 'spawn failed') + ')')));
    child.once('exit', (code, signal) => code === 0 ? resolve() : reject(
      new Error('direct download failed (' + directFailure + '); curl proxy download failed (' + (signal || code) + ')')
    ));
  });
}
async function install([file, expected]) {
  const target = join(directory, file);
  try {
    if (await hash(target) === expected) return;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await mkdir(dirname(target), {recursive:true});
  const temp = target + '.' + randomUUID() + '.part';
  try {
    console.log('Downloading ' + file);
    try { await download(origin + file, temp); }
    catch (error) { throw new Error(file + ': ' + error.message, {cause: error}); }
    if (await hash(temp) !== expected) throw new Error(file + ': SHA-256 mismatch');
    await rename(temp, target);
  } finally { await rm(temp, {force:true}); }
}
try {
  await Promise.all(Object.entries(files).map(install));
  console.log('Lean Wasm and Init verified.');
} catch (error) {
  console.error('Unable to install Lean Wasm:', error.message);
  process.exitCode = 1;
}
