// Keep keyboard focus on the same selector when CSS swaps a list for a menu.
export function syncPickerFocus(dialog, query, list, picker, selectedButton) {
  const media = dialog.ownerDocument.defaultView?.matchMedia?.(query) ?? globalThis.matchMedia?.(query);
  if (!media) return () => {};
  let lastFocus;
  function remember(event) { lastFocus = event.target; }
  function transfer() {
    const doc = dialog.ownerDocument;
    // A control becoming display:none may already have lost focus to body.
    const active = doc.activeElement === doc.body ? lastFocus : doc.activeElement;
    if (!active) return;
    if (media.matches && list.contains(active) && !picker.disabled) picker.focus();
    else if (!media.matches && active === picker) selectedButton()?.focus();
  }
  dialog.addEventListener('focusin', remember);
  media.addEventListener('change', transfer);
  return () => {
    media.removeEventListener('change', transfer);
    dialog.removeEventListener('focusin', remember);
  };
}
