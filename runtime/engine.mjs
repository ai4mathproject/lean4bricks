import { tracePack } from './trace-module.mjs';

// Shared by the browser worker and the Node verification harness. Both use the
// same Emscripten exports and install the same Init files into a private MEMFS.
export async function bootEngine({manifest, unpack, loadGlue, wasmLocation, glueLocation, onProgress}) {
  const packs = await Promise.all(manifest.packs.map(async pack => {
    const bytes = await unpack(pack.file);
    if (bytes.length !== pack.bytes) throw new Error('损坏的 Lean 库文件：' + pack.file);
    return {bytes, entries: pack.entries};
  }));
  const zipped = Uint8Array.from(atob(tracePack.gzip), ch => ch.charCodeAt(0));
  const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  packs.push({bytes:new Uint8Array(await new Response(stream).arrayBuffer()), entries:tracePack.entries});
  let messages = null;
  let checkedOnce = false;
  let lastImportReport = -Infinity;
  function collect(text) {
    if (!checkedOnce && text.startsWith('[DEBUG:PROGRESS]') && performance.now() - lastImportReport >= 500) {
      const progress = /^\[DEBUG:PROGRESS\] (\d+\/\d+)/.exec(text);
      if (progress) {
        lastImportReport = performance.now();
        onProgress('正在导入 Lean 模块：' + progress[1]);
      }
    }
    if (!messages || !text.startsWith('{')) return;
    let row;
    try { row = JSON.parse(text); } catch { return; }
    if (!row.severity) return;
    messages.push({
      severity: row.severity === 'information' ? 'info' : row.severity,
      message: String(row.data ?? row.caption ?? ''),
      line: row.pos?.line,
      column: row.pos?.column,
      endLine: row.endPos?.line,
      endColumn: row.endPos?.column,
    });
  }
  let started, failed;
  const ready = new Promise((resolve, reject) => { started = resolve; failed = reject; });
  function installFiles(bytes, entries) {
    for (const entry of entries) {
      const target = '/lib/lean/' + entry.path;
      mod.FS.mkdirTree(target.slice(0, target.lastIndexOf('/')));
      mod.FS.writeFile(target, bytes.subarray(entry.offset, entry.offset + entry.bytes));
    }
  }
  const mod = {
    noInitialRun: true,
    INITIAL_MEMORY: 512 * 1024 * 1024,
    mainScriptUrlOrBlob: glueLocation,
    locateFile: file => file.endsWith('.wasm') ? wasmLocation : file,
    print: collect,
    printErr: collect,
    onAbort: reason => failed(new Error('Lean Wasm 中止：' + reason)),
    preRun: [() => {
      mod.ENV.LEAN_PATH = '/lib/lean';
      mod.FS.mkdirTree('/bin');
      mod.FS.mkdirTree('/workspace');
      for (const {bytes, entries} of packs) installFiles(bytes, entries);
      packs.length = 0;
      mod.FS.chdir('/workspace');
    }],
    onRuntimeInitialized: () => {
      try {
        mod._lean_initialize_runtime_module();
        mod._lean_initialize();
        mod._lean_io_mark_end_initialization();
        mod._lean_init_task_manager?.();
        mod._lean_enable_initializer_execution?.();
        const result = mod._lean_init_search_path();
        if (mod.getValue(result + 7, 'i8') !== 0) throw new Error('无法初始化 Lean 库路径');
        mod._emscripten_runtime_keepalive_push?.();
        started();
      } catch (error) { failed(error); }
    }
  };
  onProgress('正在启动 Lean 编译器…');
  loadGlue(mod);
  await ready;
  function leanString(text) {
    const ptr = mod.stringToNewUTF8(text);
    const value = mod._lean_mk_string(ptr);
    mod._free(ptr);
    return value;
  }
  function check(source) {
    messages = [];
    try {
      const result = mod._lean_wasm_compile(leanString(source), leanString('Level.lean'));
      if (mod.getValue(result + 7, 'i8') !== 0) {
        throw new Error('Lean Wasm 无法加载题目所需的环境。');
      }
      // The wasm32 entry returns IO UInt32. The successful constructor stores
      // a pointer to its boxed exit code immediately after the runtime header.
      const boxed = mod.getValue(result + 8, 'i32');
      const code = mod.getValue(boxed + 8, 'i32');
      checkedOnce = true;
      const diagnostics = messages;
      const output = diagnostics.filter(item => item.severity === 'info').map(item => item.message).join('\n');
      const rejected = diagnostics.some(item => item.severity === 'error'
        || (item.severity === 'warning' && /declaration uses [`'‘]sorry/.test(item.message))
        || (item.severity === 'info' && /depends on axioms:\s*\[[^\]]*\bsorryAx\b/.test(item.message)));
      return {ok: code === 0 && !rejected, diagnostics, output};
    } finally { messages = null; }
  }
  check.installFiles = installFiles;
  return check;
}
