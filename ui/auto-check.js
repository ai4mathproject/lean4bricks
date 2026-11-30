// Keep the compiler warm while a superseded check finishes. Only the newest
// edit may publish progress or a result; rapid edits occupy one pending slot.
export function createAutoCheck({
  cancelActive,
  staleAfterMs = 2500,
  startupGraceMs = 15000,
  onIdle,
  onError = error => console.error(error),
} = {}) {
  let wanted = null;
  let active = null;
  let debounce;
  let watchdog;

  function clearWatchdog() {
    clearTimeout(watchdog);
    watchdog = undefined;
  }

  function stopActive() {
    if (!active || !cancelActive) return;
    active = null;
    cancelActive();
  }

  function drain() {
    if (!wanted?.ready || active === wanted) return;
    if (!active) {
      active = wanted;
      void execute(active);
      return;
    }
    if (!cancelActive || watchdog !== undefined) return;
    // If an obsolete tactic is stuck, the latest input must still get a turn.
    const old = active;
    watchdog = setTimeout(() => {
      watchdog = undefined;
      if (active === old && wanted?.ready) {
        stopActive();
        drain();
      }
    }, old.loading ? startupGraceMs : staleAfterMs);
  }

  async function execute(job) {
    const isCurrent = () => wanted === job;
    function noteProgress() {
      if (active !== job) return;
      // Asset downloads and import progress are shared with the next edit.
      job.loading = true;
      if (watchdog !== undefined) {
        clearWatchdog();
        drain();
      }
    }
    try {
      await job.work({isCurrent, noteProgress});
    } catch (error) {
      if (isCurrent()) onError(error);
    } finally {
      if (active === job) {
        active = null;
        clearWatchdog();
        if (isCurrent()) {
          wanted = null;
          onIdle?.();
        }
        drain();
      }
    }
  }

  function invalidate() {
    wanted = null;
    clearTimeout(debounce);
    clearWatchdog();
  }

  return {
    get busy() { return wanted !== null; },
    schedule(work, delayMs = 0) {
      clearTimeout(debounce);
      const job = {work, ready: false, loading: false};
      wanted = job;
      debounce = setTimeout(() => {
        if (wanted !== job) return;
        job.ready = true;
        drain();
      }, delayMs);
    },
    invalidate,
    cancel() {
      invalidate();
      stopActive();
    },
  };
}
