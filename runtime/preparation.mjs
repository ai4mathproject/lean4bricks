import { traceImport } from './trace-import.mjs';

// Share background readiness with real proof checks without letting a warm-up
// report a grade or change the student's proof.
export function prepareRuntime(compile, dispose) {
  let version = 0, warmed = false, state = {phase:'idle'};
  const listeners = new Set();
  function notify(next) {
    if (state.phase === next.phase && !next.message && !state.message) return;
    state = next;
    for (const listener of listeners) listener(state);
  }
  async function check(source, options = {}) {
    const generation = version;
    try {
      const result = await compile(source, {...options, onProgress(message, detail) {
        if (generation !== version) return;
        if (detail && ['assets','engine','imports'].includes(detail.phase)) notify({...detail, message});
        options.onProgress?.(message,detail);
      }});
      if (generation === version) notify({phase:'ready'});
      return result;
    } catch (error) {
      if (generation === version) notify({phase:'idle'});
      throw error;
    }
  }
  return {
    check,
    warm(level) {
      if (warmed || !level || !globalThis.crossOriginIsolated || globalThis.navigator?.connection?.saveData) return;
      warmed = true;
      notify({phase:'starting'});
      // Start immediately, alongside the course text request. Use the current
      // course pack so that the first submitted proof reuses its environment.
      void check(traceImport + level.prelude + '\nexample : True := True.intro\n', {
        levelId:level.id, trustedPreludeLength:level.prelude.length,
      }).catch(() => { /* The student's next check retries and can show the error. */ });
    },
    observe(listener) { listeners.add(listener); listener(state); return () => listeners.delete(listener); },
    cancel() { version++; warmed = false; notify({phase:'idle'}); dispose(); },
  };
}
