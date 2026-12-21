export const close = {'(':')','{':'}','[':']','⟨':'⟩','⦃':'⦄','«':'»'};

export function groupEnd(s, start) {
  const stack = [];
  for (let p = start; p < s.length; p++) {
    const ch = s[p];
    if (close[ch]) stack.push(close[ch]);
    else if (ch === stack.at(-1)) stack.pop();
    if (!stack.length) return p + 1;
  }
  return -1;
}

// Parse argument boundaries from Lean's own pretty-printer; never use this
// formatting code to decide whether a mathematical rule applies.
export function words(s) {
  const out = [];
  for (let i = 0; i < s.length;) {
    if (/\s/u.test(s[i])) { i++; continue; }
    const start = i;
    while (i < s.length && !/\s/u.test(s[i])) {
      if (close[s[i]]) { i = groupEnd(s,i); if (i < 0) return []; }
      else i++;
    }
    out.push(s.slice(start,i));
  }
  return out;
}
