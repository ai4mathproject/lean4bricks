import { msg } from '../i18n/ui.js';
// Identify common diagnostics from the bundled Lean compiler. Keep the exact
// diagnostic alongside each translation, including messages we do not recognize.
function payloadAfter(lines, at) {
  if (at < 0) return '';
  const payload = [];
  for (const line of lines.slice(at + 1)) {
    if (!line.startsWith('  ')) break;
    payload.push(line.slice(2));
  }
  return payload.join('\n').trim();
}

export function explainDiagnostic(message) {
  const lines = message.trim().split(/\r?\n/);
  const first = lines[0];
  if (/^(?:Application type mismatch|Type mismatch)\b/i.test(first)) {
    const actual = payloadAfter(lines, lines.findIndex(l => /^has type\s*$/i.test(l)));
    const expected = payloadAfter(lines, lines.findIndex(l => /^(?:of sort .+ )?but is expected to have type\s*$/i.test(l)));
    return {
      title: /^Application/i.test(first) ? msg("参数类型不匹配", "Argument type mismatch") : msg("这一步的类型不匹配", "Type mismatch in this step"),
      ...(actual && expected ? { fields: [[msg("实际类型", "Given type"), actual], [msg("期望类型", "Expected type"), expected]] } : {}),
    };
  }
  if (/did not find an occurrence of the pattern/i.test(first)) {
    const pattern = payloadAfter(lines, 0);
    return { title: msg("改写时找不到匹配的式子", "The rewrite found no matching expression"), ...(pattern ? {fields: [[msg("要匹配的式子", "Pattern to match"), pattern]]} : {}) };
  }
  const unknown = /^(?:Unknown (?:identifier|constant)|unknown declaration)\s+[`'‘]([^`'’]+)[`'’]/i.exec(first);
  if (unknown) return {title: msg("Lean 找不到这个名称", "Lean cannot find this name"), fields: [[msg("未找到的名称", "Name used"), unknown[1]]]};
  if (/^unknown tactic\b/i.test(first)) return {title: msg("Lean 无法识别这个策略", "Unknown tactic")};
  if (/no goals to be solved/i.test(first)) return {title: msg("执行这一步前，所有目标都已证明", "There are no goals left at this step"), note: msg("检查是否多写了这一步。", "Check whether this step is still needed.")};
  if (/^unsolved goals\b/i.test(first)) return {title: msg("这一部分还有待证目标", "This part still has open goals")};
  if (/^(unexpected (?:token|identifier|end of input)|expected token|incomplete proof syntax)\b/i.test(first)) {
    return {title: msg("Lean 无法解析这一步的写法", "Lean could not parse this step"), note: msg("检查这里的关键字、括号和缩进。", "Check the keywords, brackets and indentation here.")};
  }
  if (/declaration uses [`'‘]sorry/i.test(first)) return {title: msg("证明中还有占位符", "The proof contains a placeholder"), note: msg("补全使用 sorry 或 admit 的地方。", "Replace each sorry or admit with a proof.")};
  const failed = /^tactic [`'‘]([^`'’]+)[`'’] failed/i.exec(first);
  if (failed) return {title: msg("策略 {tactic} 执行失败", "The tactic {tactic} failed here", {tactic:failed[1]}), note: first.slice(failed[0].length).replace(/^:\s*/, '') || undefined};
  return {title: first.length > 100 ? first.slice(0, 100) + '…' : first || msg("Lean 没有接受这一步", "Lean did not accept this step")};
}

export function diagnosticItems(result) {
  if (!result || result.ok || result.incomplete) return [];
  if (result.failed) {
    const message = result.message || msg("请确认 Lean 已启动，然后重试。", "Check that the Lean runtime is ready.");
    const first = message.split('\n')[0];
    const title = /[\u4e00-\u9fff]/.test(first) ? (first.length > 100 ? first.slice(0,100) + '…' : first)
      : msg("本机 Lean 暂时无法完成检查", "The local Lean checker could not finish");
    return [{ title, raw: title === message ? '' : message, system: true }];
  }
  const items = [];
  const seen = new Set();
  // Earlier errors usually explain later ones. Keep their compiler order and
  // leave warnings/trace output behind the primary error.
  const diagnostics = (result.diagnostics ?? []).map(d => typeof d === 'string' ? {message:d} : d);
  for (const diagnostic of diagnostics.filter(d => d.severity === 'error' || !d.severity)
    .concat(diagnostics.filter(d => d.severity && d.severity !== 'error'))) {
    const raw = diagnostic.message;
    if (!raw?.trim()) continue;
    const line = Number.isSafeInteger(diagnostic.sourceLine) && diagnostic.sourceLine > 0 ? diagnostic.sourceLine : undefined;
    const key = JSON.stringify([line, raw]);
    if (seen.has(key)) continue;
    seen.add(key);
    const summary = diagnostic.severity === 'info' ? {title:msg("Lean 补充信息", "Lean information")} : explainDiagnostic(raw);
    items.push({ ...summary, line, raw });
  }
  if (result.message && !items.some(item => item.raw === result.message)) {
    const explicitHole = result.placeholder || result.message.includes('占位符');
    if (explicitHole) {
      if (!items.some(item => item.title === msg("证明中还有占位符", "The proof contains a placeholder"))) items.unshift({title:msg("证明中还有占位符", "The proof contains a placeholder"), note:msg("补全使用 sorry 或 admit 的地方。", "Replace each sorry or admit with a proof.")});
    } else items.unshift({title: result.message});
  }
  return items.length ? items : [{title:msg("Lean 未返回详细错误信息", "Lean returned no error details")}];
}

const rendered = new WeakMap();

export function renderDiagnostics(host, result, {mode = 'code', stepForLine, onLocate, expandLean=false} = {}) {
  const cached = rendered.get(host);
  // A branch change or a hint can repaint the stage while the reader has the
  // compiler output open. Preserve native disclosure and keyboard focus.
  if (cached && cached.result === result && cached.mode === mode && host.firstElementChild === cached.panel) {
    cached.locate = onLocate;
    return;
  }
  const items = diagnosticItems(result);
  if (!items.length) {
    rendered.delete(host);
    host.replaceChildren();
    return;
  }
  const doc = host.ownerDocument;
  function node(tag, cls, text) {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  const panel = node('div', 'diagnostic-stack');
  const state = { result, mode, panel, locate: onLocate };
  function card(item) {
    const el = node('section', 'proof-diagnostic');
    if (item.system) el.classList.add('diagnostic-system');
    const head = node('div', 'diagnostic-head');
    head.append(node('strong', 'diagnostic-title', item.title));
    if (item.line) {
      const step = mode === 'blocks' ? stepForLine?.(item.line) : undefined;
      const label = step ? msg("第 {n} 块", "Block {n}", {n:step}) : msg("第 {n} 行", "Line {n}", {n:item.line});
      const clickable = onLocate && (mode !== 'blocks' || step);
      const position = node(clickable ? 'button' : 'span', 'diagnostic-position', label);
      if (clickable) {
        position.type = 'button';
        position.setAttribute('aria-label', msg("定位到{location}", "Go to {location}", {location:label}));
        position.addEventListener('click', () => state.locate?.(item.line));
      }
      head.append(position);
    }
    el.append(head);
    if (item.note) el.append(node('p', 'diagnostic-note', item.note));
    if (item.fields?.length) {
      const list = node('dl', 'diagnostic-fields');
      for (const [label, value] of item.fields) {
        const body = node('dd');
        body.append(node('code', '', value));
        list.append(node('dt', '', label), body);
      }
      el.append(list);
    }
    if (item.raw && item.raw !== item.title) {
      const raw = node('details', 'diagnostic-raw');
      raw.open=expandLean && !item.system;
      raw.append(node('summary', '', item.system ? msg("技术详情", "Technical details") : msg("Lean 原文", "Original Lean message")), node('pre', '', item.raw));
      el.append(raw);
    }
    return el;
  }
  panel.append(card(items[0]));
  if (items.length > 1) {
    const more = node('details', 'diagnostic-more');
    more.append(node('summary', '', msg("其余 {n} 条消息", "Additional diagnostics: {n}", {n:items.length - 1})), ...items.slice(1).map(card));
    panel.append(more);
  }
  host.replaceChildren(panel);
  rendered.set(host, state);
}
