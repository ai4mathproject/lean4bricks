import { courseClient } from './course-packs.mjs';
import { msg } from '../i18n/ui.js';
import { runtimeMessage } from './status.mjs';

function describeFailure(message) {
  if (/exports count.*(?:limit|maximum)|(?:maximum|too many).*exports/i.test(message)) {
    return msg('当前浏览器不支持此 Lean WebAssembly 构建所需的导出数量。请使用新版浏览器，例如 Chrome 或 Edge 133 及以上版本。', 'This browser supports too few WebAssembly exports. Use a recent browser such as Chrome or Edge 133 or later.');
  }
  return runtimeMessage(message);
}

export function connectChecker(worker, onClosed = () => {}) {
  const pending = new Map();
  let sequence = 0;
  let closed = false;
  let warmed = false;
  let timer;
  function close(error = new Error(msg('Lean 检查已取消', 'Lean check cancelled'))) {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    for (const item of pending.values()) item.reject(error);
    pending.clear();
    worker.terminate();
    onClosed();
  }
  function armTimer() {
    clearTimeout(timer);
    if (pending.size) timer = setTimeout(() => close(new Error(
      warmed ? msg('Lean 检查超时，请调整证明后重试。', 'The Lean check timed out. Adjust the proof and try again.')
        : msg('Lean 启动或下载超时，请重试。', 'Lean startup or download timed out. Try again.')
    )), warmed ? 30000 : 180000);
  }
  function receive(data) {
    if (data.type === 'fatal') return close(new Error(describeFailure(data.message)));
    if (data.type === 'progress') {
      if (!warmed) armTimer();
      for (const item of pending.values()) item.onProgress?.(runtimeMessage(data.message, data.detail), data.detail);
    }
    if (data.type !== 'result') return;
    const item = pending.get(data.id);
    if (!item) return;
    warmed = true;
    pending.delete(data.id);
    item.resolve(data.result);
    armTimer();
  }
  if (worker.addEventListener) {
    worker.addEventListener('message', event => receive(event.data));
    worker.addEventListener('error', event => close(new Error(describeFailure(event.message || msg('Lean Worker 启动失败', 'The Lean worker failed to start')))));
    worker.addEventListener('messageerror', () => close(new Error(msg('无法读取 Lean Worker 响应', 'Could not read the Lean worker response'))));
  } else {
    worker.on('message', receive);
    worker.on('error', close);
    worker.on('exit', code => close(new Error(msg('Lean Worker 已退出：{code}', 'Lean worker exited: {code}', {code}))));
  }
  return {
    get busy() { return pending.size > 0; },
    get closed() { return closed; },
    check(source, {onProgress, levelId, trustedPreludeLength} = {}) {
      if (closed) return Promise.reject(new Error(msg('Lean Worker 已关闭', 'The Lean worker has closed')));
      if (typeof source !== 'string') return Promise.reject(new TypeError('Expected Lean source text'));
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        pending.set(id, {resolve, reject, onProgress});
        if (pending.size === 1) armTimer();
        try { worker.postMessage({id, source, levelId, trustedPreludeLength}); } catch (error) { close(error); }
      });
    },
    dispose: () => close()
  };
}

const client = courseClient(() => connectChecker(new Worker(new URL('./worker.js', import.meta.url))));

export function check(source, options) {
  if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    return Promise.reject(new Error(msg('当前 Lean 构建需要跨源隔离。请使用 localhost 或 HTTPS，并设置 COOP、COEP 响应头。', 'This Lean build requires cross-origin isolation. Serve it on localhost or HTTPS with COOP and COEP headers.')));
  }
  return client.check(source, options);
}

export function dispose() { client.dispose(); }
