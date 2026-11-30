// Reproducible core-only mirror. Running again verifies and reuses all valid files.
import {createHash, randomUUID} from 'node:crypto';
import {createReadStream, createWriteStream} from 'node:fs';
import {mkdir, rename, rm} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {spawn} from 'node:child_process';

import {mirrorCommit, runtimeAssets} from '../runtime/asset-manifest.mjs';
const origin = 'https://raw.githubusercontent.com/live-codes/browser-lean/' + mirrorCommit + '/public/lean-wasm/';
const directory = fileURLToPath(new URL('../assets/', import.meta.url));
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
async function install({path: file, sha256: expected}) {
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
  await Promise.all(runtimeAssets.map(install));
  console.log('Lean Wasm and Init verified.');
} catch (error) {
  console.error('Unable to install Lean Wasm:', error.message);
  process.exitCode = 1;
}
