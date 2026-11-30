import { msg } from '../i18n/ui.js';

export function createPreparationNotice($) {
  const notice = $('[data-runtime-prep]');
  const title = $('[data-prep-title]');
  const bar = $('[data-prep-bar]');
  const detail = $('[data-prep-detail]');
  let latest, timer;

  function paint() {
    const {phase, cachedBytes = 0, fetchedBytes = 0, networkBytes = 0, totalBytes} = latest;
    const showBytes = phase === 'assets' && totalBytes > 0 && fetchedBytes + networkBytes > 0;
    const local = phase === 'engine' || phase === 'imports' || (phase === 'assets' && cachedBytes > 0);
    const label = showBytes ? msg('正在读取 Lean 资源…', 'Loading Lean assets…')
      : local ? msg('正在本机启动 Lean…', 'Starting Lean on this device…')
      : msg('正在准备 Lean…', 'Preparing Lean…');
    if (title.textContent !== label) title.textContent = label;
    bar.hidden = !showBytes;
    if (showBytes) {
      bar.max = totalBytes;
      bar.value = Math.min(totalBytes, cachedBytes + fetchedBytes + networkBytes);
    }
    detail.textContent = showBytes ? latest.message || '' : '';
    notice.hidden = false;
  }

  return info => {
    latest = info;
    if (info.phase === 'idle' || info.phase === 'ready') {
      clearTimeout(timer);
      timer = undefined;
      notice.hidden = true;
      return false;
    }
    if (!notice.hidden) paint();
    else timer ??= setTimeout(paint, 800);
    return true;
  };
}
