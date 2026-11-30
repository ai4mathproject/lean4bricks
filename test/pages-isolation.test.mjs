import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const script = readFileSync(new URL('../coi-serviceworker.js', import.meta.url), 'utf8');

test('Pages registers in the project subpath and retains its reload guard when storage is blocked', async () => {
  const src = 'https://example.github.io/bricks_nng/coi-serviceworker.js';
  let reloads = 0;
  const history = {state:{other:1}, replaceState(s) { this.state=s; }};
  const window = {crossOriginIsolated:false, isSecureContext:true, history,
    get sessionStorage() { throw new Error('blocked'); },
    document:{currentScript:{src}}, location:{reload() { reloads++; }}, coi:{quiet:true}};
  const navigator = {serviceWorker:{register:async url => {
    assert.equal(url,src);
    return {active:true, addEventListener(){}};
  }}};
  runInNewContext(script, {window,navigator, console});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reloads,1);
  assert.equal(history.state.other,1);
  runInNewContext(script, {window,navigator,console});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reloads,1);
});

test('the Pages service worker preserves bytes and supplies isolation headers', async () => {
  const handlers = new Map();
  const self = {addEventListener:(name,fn)=>handlers.set(name,fn)};
  const bytes = Uint8Array.of(31,139,8,0);
  runInNewContext(script,{self,Request,Response,Headers,console,
    fetch:async () => new Response(bytes,{headers:{'Content-Type':'application/gzip'}})});
  const response = await new Promise(resolve => handlers.get('fetch')({
    request:new Request('https://example.github.io/bricks_nng/assets/lean.wasm.gz'), respondWith:resolve}));
  assert.equal(response.headers.get('cross-origin-opener-policy'),'same-origin');
  assert.equal(response.headers.get('cross-origin-embedder-policy'),'require-corp');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
});
