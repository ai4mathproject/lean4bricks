// Each batch describes one immutable proof prefix. Invalidate synchronously on
// editing or switching lessons, including when the text later returns to A.
export function createRuleFilter(query, onResult) {
  let key, timer, controller, generation = 0;
  let state = 'off', applicable = new Set(), uncertain = [];
  return {
    get state() { return state; },
    get size() { return applicable.size; },
    get uncertain() { return uncertain; },
    has(tactic) { return applicable.has(tactic); },
    update(level, prefix, candidates, status) {
      const next = status === 'off' ? 'off' : JSON.stringify([level.id, prefix, candidates, status]);
      if (next === key) return false;
      key = next;
      const token = ++generation;
      clearTimeout(timer);
      controller?.abort();
      applicable = new Set();
      uncertain = [];
      state = status;
      if (status !== 'ready') return true;
      if (!query) { state = 'unavailable'; return true; }
      state = 'loading';
      controller = new AbortController();
      const signal = controller.signal;
      timer = setTimeout(async () => {
        let result;
        try { result = await query(level, prefix, candidates, {signal}); }
        catch { result = {available:false}; }
        if (generation !== token) return;
        applicable = new Set(result?.applicable || []);
        uncertain = result?.uncertain || [];
        state = result?.available ? 'done' : 'unavailable';
        onResult();
      }, 120);
      return true;
    },
  };
}
