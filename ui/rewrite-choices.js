// At most one read-only probe is active. Coalesce identical requests, and
// skip old branches/rows that disappeared before reaching the compiler.
export function createRewriteLookup(probe) {
  const entries = new Map();
  let busy = false;
  let activeEntry;
  async function drain() {
    if (busy) return;
    busy = true;
    try {
      for (const [key, entry] of entries) {
        if (!entry.waiters.length) continue;
        let result = null;
        if (entry.waiters.some(w => w.wanted())) {
          activeEntry = entry;
          entry.controller = new AbortController();
          try { result = await probe(entry.level, entry.prefix, entry.rule, {start:entry.start, instances:entry.instances, signal:entry.controller.signal}); }
          catch { result = {available:false}; }
          activeEntry = null;
        }
        for (const w of entry.waiters.splice(0)) w.resolve(result);
        if (result?.available) entry.result = result;
        else entries.delete(key);
      }
      if (entries.size > 96) {
        for (const [key, entry] of entries) {
          if (!entry.waiters.length) entries.delete(key);
          if (entries.size <= 96) break;
        }
      }
    } finally { busy = false; }
  }
  const lookup = (level, prefix, rule, wanted, start = 1, instances = false) => {
    const key = JSON.stringify([level.id, prefix, rule, start, instances]);
    const entry = entries.get(key) ?? {level, prefix, rule, start, instances, waiters:[]};
    if (entry.result) return Promise.resolve(entry.result);
    entries.set(key, entry);
    const promise = new Promise(resolve => entry.waiters.push({resolve, wanted}));
    queueMicrotask(drain);
    return promise;
  };
  lookup.retire = () => queueMicrotask(() => {
    if (activeEntry && activeEntry.waiters.every(w => !w.wanted())) activeEntry.controller.abort();
  });
  return lookup;
}
