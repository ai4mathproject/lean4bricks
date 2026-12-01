import { traceImport } from './trace-import.mjs';
// Source-only deployments can omit the optional pack directory.
let catalog;
try { ({catalog} = await import('../packs/catalog.mjs')); }
catch { /* Missing or incompatible manifests leave the source compiler available. */ }
if (!catalog || !Array.isArray(catalog.packs)) catalog = { packs: [] };

export async function digest(bytes) {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('');
}

export function coursePack(levelId) {
  if (typeof levelId !== 'string') return null;
  const world = levelId.replace(/-\d+$/, '');
  return catalog.packs.find(pack => pack.levelIds?.includes(levelId) || pack.worlds.includes(world)) ?? null;
}

// An optional asset must not consume the main prover watchdog if a static
// host stalls. The abort signal covers both response headers and body.
export async function fetchOptionalPack(url, timeoutMs = 7000) {
  const response = await fetch(url, {signal: AbortSignal.timeout(timeoutMs)});
  if (!response.ok) throw new Error('缺少预编译课程包（' + response.status + '）');
  return new Uint8Array(await response.arrayBuffer());
}

// A worker may import one optimized prefix plus the ordinary Init environment.
// Lean's import cache retains environments, so a different pack gets a fresh worker.
export function courseClient(createClient) {
  let current, key;
  return {
    check(source, options = {}) {
      const requested = coursePack(options.levelId)?.name;
      if (current?.closed || (requested && key && key !== requested && !current?.busy)) {
        current?.dispose();
        current = null;
        key = null;
      }
      current ??= createClient();
      if (requested && !key) key = requested;
      // Preserve existing in-flight requests. A concurrent request for a second
      // pack can use raw course source on this worker; never import that second pack.
      return current.check(source, !requested || requested === key ? options : {onProgress: options.onProgress});
    },
    dispose() { current?.dispose(); current = null; key = null; },
  };
}

// Verification and line preservation happen inside the Worker. All failure
// paths retain the unmodified source and the ordinary compiler/axiom audit.
export function withCoursePacks(check, { wasmHash, readPack, onProgress }) {
  let installedName, disabled = false, verifiedPrefix;
  return async (source, {levelId, trustedPreludeLength} = {}) => {
    const pack = coursePack(levelId);
    const extraImport = source.startsWith(traceImport) ? traceImport : '';
    const courseSource = source.slice(extraImport.length);
    if (!pack || disabled || (installedName && installedName !== pack.name)
        || !Number.isSafeInteger(trustedPreludeLength) || trustedPreludeLength > courseSource.length
        || pack.prefixLength > trustedPreludeLength || courseSource[pack.prefixLength] !== '\n') {
      return check(source);
    }
    const prefix = courseSource.slice(0, pack.prefixLength);
    try {
      if (prefix !== verifiedPrefix) {
        if (await digest(new TextEncoder().encode(prefix)) !== pack.prefixHash) return check(source);
        verifiedPrefix = prefix;
      }
      if (!installedName) {
        if (await wasmHash !== catalog.wasmHash) throw new Error('编译器版本与课程包不匹配');
        const bytes = await readPack(pack);
        if (await digest(bytes) !== pack.compressedHash) throw new Error('课程包校验失败');
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const contents = new Uint8Array(await new Response(stream).arrayBuffer());
        const total = pack.entries.reduce((sum, entry) => sum + entry.bytes, 0);
        if (contents.length !== total) throw new Error('课程包大小不匹配');
        check.installFiles(contents, pack.entries);
        installedName = pack.name;
      }
      const header = ['import ' + pack.name, ...pack.scope].join('\n');
      const padding = prefix.split('\n').length - header.split('\n').length;
      if (padding < 0) return check(source);
      const optimized = extraImport + header + '\n'.repeat(padding) + courseSource.slice(pack.prefixLength);
      const result = check(optimized);
      const packImportLine = extraImport ? 2 : 1;
      if (result.diagnostics.some(d => d.severity === 'error' && d.line === packImportLine)) {
        throw new Error('Lean 无法导入课程包');
      }
      return { ...result, precompiled: pack.name };
    } catch (error) {
      // A Wasm stack trap can leave the compiler mid-operation. Let the
      // client discard this worker instead of calling into it again.
      if (error?.name === 'RangeError' && /stack/i.test(error.message)) throw error;
      disabled = true;
      onProgress('已切换至课程源码：' + (error?.message || error));
      return check(source);
    }
  };
}
