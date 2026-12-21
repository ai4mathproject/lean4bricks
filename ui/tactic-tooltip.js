import {tacticName} from './reference/tactics.js';
import { msg } from '../i18n/ui.js';
import { describeRewrite } from './rewrite-direction.js';

export function tooltipParts(guides, commands, level) {
  return commands.map(({source, template, context, match}) => {
    const name = tacticName(template || source);
    const guide = guides.get(name);
    const code = source || guide?.example || template;
    const direction = source && describeRewrite(source, level, context);
    const pairs = direction?.rules.map(rule => {
      const sides = direction.rules.length === 1 && match ? [match.from, match.to] : rule.sides;
      return sides ? (rule.reverse ? sides[1] + ' <- ' + sides[0] : sides.join(' → ')) : '';
    }).filter(Boolean) || [];
    return {name, code, example:!source, pairs, cases:guide?.caseExamples?.(code) || [],
      description:guide?.description || '', lang:guide?.descriptionLang};
  });
}

// One floating, non-interactive description for the studio. The owners and
// their parameter closures can disappear when a learner changes level or mode.
let nextId = 0;
export function createTacticTooltips(root) {
  const doc = root.ownerDocument, view = doc.defaultView;
  const tip = doc.createElement('aside');
  tip.className = 'tactic-tooltip';
  tip.id = 'brick-tactic-tip-' + ++nextId;
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  root.append(tip);
  const descriptions = new WeakMap();
  let active, described, hovered, timer;

  function checkKey(event) { if (event.key === 'Escape') hide(); }
  function outside(event) { if (!tip.contains(event.target)) hide(); }

  function hide() {
    clearTimeout(timer);
    if (described) {
      const ids = (described.getAttribute('aria-describedby') || '').split(/\s+/u).filter(id => id && id !== tip.id);
      if (ids.length) described.setAttribute('aria-describedby', ids.join(' '));
      else described.removeAttribute('aria-describedby');
    }
    tip.hidden = true;
    doc.removeEventListener('scroll', outside, true);
    doc.removeEventListener('pointerdown', outside, true);
    doc.removeEventListener('keydown', checkKey);
    view.removeEventListener('resize', place);
    active = described = null;
  }
  function place() {
    if (!active?.isConnected || active.closest('[hidden]')) return hide();
    const rect = active.getBoundingClientRect(), panel = tip.getBoundingClientRect();
    const width = doc.documentElement.clientWidth || view.innerWidth;
    const height = doc.documentElement.clientHeight || view.innerHeight;
    const below = height - rect.bottom, above = rect.top;
    const top = below >= panel.height + 12 || below >= above ? rect.bottom + 5 : rect.top - panel.height - 5;
    tip.style.left = Math.max(6, Math.min(rect.left, width - panel.width - 6)) + 'px';
    tip.style.top = Math.max(6, Math.min(top, height - panel.height - 6)) + 'px';
  }
  function line(tag, value, parent = tip) {
    const node = doc.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  }
  function render() {
    const description = descriptions.get(active)();
    if (!description) return hide();
    const {label, parts} = description;
    tip.replaceChildren();
    line('strong', label);
    for (const part of parts) {
      if (part.description) {
        const text = line('p', part.description);
        if (part.lang) text.lang = part.lang;
      }
      if (part.example) line('small', msg('示例', 'Example'));
      line('code', part.code).dir = 'ltr';
      if (part.cases?.length) {
        line('small',msg('以本关的初始目标为例', 'Example at this level’s starting goal'));
        line('code',part.cases.join('\n\n')).dir = 'ltr';
      }
      for (const pair of part.pairs) line('span', pair).className = 'tactic-tooltip-pair';
    }
    tip.hidden = false;
    place();
  }
  function show(owner, target) {
    clearTimeout(timer);
    if (active === owner && described === target) return;
    hide();
    active = owner;
    described = target;
    const ids = (target.getAttribute('aria-describedby') || '').split(/\s+/u).filter(Boolean);
    target.setAttribute('aria-describedby', [...ids,tip.id].join(' '));
    render();
    if (!active) return;
    doc.addEventListener('scroll', outside, true);
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('keydown', checkKey);
    view.addEventListener('resize', place);
  }
  function leave(event) {
    if (!active || active.contains(event.relatedTarget) || tip.contains(event.relatedTarget)) return;
    if (event.type === 'focusout' ? hovered === active : active.contains(doc.activeElement)) return;
    clearTimeout(timer);
    timer = setTimeout(hide, 140);
  }
  tip.addEventListener('pointerenter', () => { hovered = active; clearTimeout(timer); });
  tip.addEventListener('pointerleave', event => { hovered = null; leave(event); });
  root.addEventListener('dragstart', hide);
  return {
    bind(owner, getDescription) {
      descriptions.set(owner, getDescription);
      owner.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch') return;
        hovered = owner;
        show(owner, owner.querySelector('button.palette-piece:enabled') || owner);
      });
      owner.addEventListener('pointerleave', event => { if (hovered === owner) hovered = null; leave(event); });
      owner.addEventListener('focusin', event => show(owner, event.target));
      owner.addEventListener('focusout', leave);
      owner.addEventListener('pointerup', event => {
        if (event.pointerType === 'touch' && owner.classList.contains('step-block') &&
            !event.target.closest('button, select, summary, a, input')) show(owner, owner);
      });
    },
    refresh(owner) { if (active === owner) render(); },
    hideWithin(container) {
      if (hovered && container.contains(hovered)) hovered = null;
      if (active && container.contains(active)) hide();
    },
    hide,
  };
}
