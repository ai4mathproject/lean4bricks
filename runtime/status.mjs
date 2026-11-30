import { msg } from '../i18n/ui.js';

// The compiler worker has no UI language. Match only messages emitted by
// our asset loader, outside the Lean error/diagnostic stream.
const labels = new Map([
  ['正在读取 Lean 和基础库…', 'Loading Lean and the core library…'],
  ['正在准备 Lean 运行时…', 'Preparing the Lean runtime…'],
  ['正在启动 Lean 编译器…', 'Starting the Lean compiler…'],
  ['无法初始化 Lean 库路径', 'Could not initialize the Lean library path'],
  ['Lean Wasm 无法加载题目所需的环境。', 'Lean Wasm could not load the environment for this level.'],
  ['编译器版本与课程包不匹配', 'The course pack targets a different compiler build'],
  ['课程包校验失败', 'Course pack checksum mismatch'],
  ['课程包大小不匹配', 'Course pack size mismatch'],
  ['Lean 无法导入课程包', 'Lean could not import the course pack'],
]);

export function runtimeMessage(message, detail) {
  if (detail?.phase === 'assets' && (detail.networkBytes || detail.cachedBytes || detail.fetchedBytes)) {
    const {networkBytes = 0, cachedBytes = 0, fetchedBytes = 0, totalBytes} = detail;
    const mib = bytes => (bytes / 1048576).toFixed(1);
    if (fetchedBytes) return msg('已读取 {read} / {total} MiB', 'Loaded {read} / {total} MiB',
      {read: mib(networkBytes + cachedBytes + fetchedBytes), total: mib(totalBytes)});
    const values = {download: mib(networkBytes), cached: mib(cachedBytes), total: mib(totalBytes)};
    if (!networkBytes) return msg('已从本地缓存读取 {cached} / {total} MiB',
      'Read from local cache: {cached} / {total} MiB', values);
    if (!cachedBytes) return msg('已下载 {download} / {total} MiB', 'Downloaded {download} / {total} MiB', values);
    return msg('已下载 {download} MiB，已从本地缓存读取 {cached} MiB，共 {total} MiB',
      'Downloaded {download} MiB, read {cached} MiB from local cache, {total} MiB total', values);
  }
  if (labels.has(message)) return msg(message, labels.get(message));
  const prefix = '已切换至课程源码：';
  if (message.startsWith(prefix)) return msg('已切换至课程源码：{reason}',
    'Using course source: {reason}', {reason:runtimeMessage(message.slice(prefix.length))});
  const dynamic = [
    [/^正在读取 Lean 资源：(.+)$/u, '正在读取 Lean 资源：{value}', 'Loading Lean assets: {value}'],
    [/^正在导入 Lean 模块：(.+)$/u, '正在导入 Lean 模块：{value}', 'Importing Lean modules: {value}'],
    [/^Lean 资源大小不匹配：(.+)$/u, 'Lean 资源大小不匹配：{value}', 'Lean asset size mismatch: {value}'],
    [/^Lean 资源校验失败：(.+)$/u, 'Lean 资源校验失败：{value}', 'Lean asset checksum mismatch: {value}'],
    [/^缺少 Lean 资源 (.+)$/u, '缺少 Lean 资源 {value}', 'Missing Lean asset {value}'],
    [/^缺少预编译课程包（(\d+)）$/u, '缺少预编译课程包（{value}）', 'Missing precompiled course pack (HTTP {value})'],
    [/^损坏的 Lean 库文件：(.+)$/u, '损坏的 Lean 库文件：{value}', 'Damaged Lean library file: {value}'],
    [/^Lean Wasm 中止：(.+)$/u, 'Lean Wasm 中止：{value}', 'Lean Wasm stopped: {value}'],
  ];
  for (const [pattern, zh, en] of dynamic) {
    const match = pattern.exec(message);
    if (match) return msg(zh, en, {value:match[1]});
  }
  return message;
}
