import { uiText } from '../i18n/ui.js';

// Move the live panels instead of duplicating selects, textareas or hint regions.
export function arrangeStudio(root) {
  const find = selector => root.querySelector(selector);
  const narrow = globalThis.matchMedia?.('(max-width: 43.99rem)');
  const stacked = globalThis.matchMedia?.('(max-width: 65.99rem)');
  const picker = find('#course-picker');
  const navButton = find('[data-nav-toggle]');
  const toolButton = find('[data-tool-toggle]');
  const tools = find('#tool-contents');
  const context = find('[data-context-wrap]');
  const stage = find('.stage');
  const toolbox = find('.toolbox');
  const desk = find('.desk');
  const actions = find('.nav-actions');
  const lessonLinks = find('.lesson-links');
  const lessonHead = find('.lesson-head');
  let navOpen = false;
  let toolsOpen = false;
  let hasToolHint = false;
  let wasNarrow;

  function paint() {
    const compact = Boolean(narrow?.matches);
    picker.hidden = compact && !navOpen;
    tools.hidden = compact && !toolsOpen;
    navButton.hidden = toolButton.hidden = !compact;
    navButton.setAttribute('aria-expanded', String(!picker.hidden));
    toolButton.setAttribute('aria-expanded', String(!tools.hidden));
    toolButton.textContent = uiText(tools.hidden ? '展开' : '收起');
    toolButton.setAttribute('aria-label', uiText(tools.hidden ? '展开积木箱' : '收起积木箱'));
    find('[data-tool-hint]').hidden = !tools.hidden || !hasToolHint;
  }
  function reflow() {
    const active = root.ownerDocument.activeElement;
    const compact = Boolean(narrow?.matches);
    if (wasNarrow !== compact) {
      if (compact) {
        navOpen = picker.contains(active) || lessonLinks.contains(active);
        toolsOpen = tools.contains(active);
      }
      context.open = !compact || context.contains(active);
      wasNarrow = compact;
    }
    // Keyboard and reading order follow the physical panel order at each size.
    if (stacked?.matches) {
      if (stage.nextElementSibling !== toolbox) toolbox.before(stage);
    } else if (desk.nextElementSibling !== stage) {
      desk.after(stage);
    }
    if (compact) {
      if (actions.nextElementSibling !== picker) actions.after(picker);
      if (lessonLinks.parentElement !== picker) picker.append(lessonLinks);
    } else if (picker.nextElementSibling !== actions) {
      actions.before(picker);
    }
    if (!compact && lessonLinks.parentElement !== lessonHead) lessonHead.append(lessonLinks);
    paint();
    if (!compact && active === navButton) {
      picker.querySelector('select').focus({preventScroll:true});
    } else if (!compact && active === toolButton) {
      tools.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    } else if (active && root.contains(active) && root.ownerDocument.activeElement !== active && !active.closest('[hidden]')) {
      active.focus({preventScroll:true});
    }
  }
  navButton.addEventListener('click', () => { navOpen = !navOpen; paint(); });
  toolButton.addEventListener('click', () => { toolsOpen = !toolsOpen; paint(); });
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && narrow?.matches) closePicker();
  });
  function closePicker() {
    if (!narrow?.matches || !navOpen) return;
    navOpen = false;
    paint();
    navButton.focus({preventScroll:true});
  }
  narrow?.addEventListener('change', reflow);
  stacked?.addEventListener('change', reflow);
  reflow();
  return {
    closePicker,
    showTools() { toolsOpen = true; paint(); },
    toolHint(available) { hasToolHint = available; paint(); },
  };
}

// Keep the operated row in the canvas without scrolling the entire lesson.
export function revealStep(root, index) {
  const canvas = root.querySelector('.workspace-area');
  const row = root.querySelector('[data-steps]').children[index];
  if (!row || canvas.clientHeight >= canvas.scrollHeight) return;
  const bounds = canvas.getBoundingClientRect();
  const step = row.getBoundingClientRect();
  if (step.top < bounds.top + 8 || step.height >= canvas.clientHeight) {
    canvas.scrollTop += step.top - bounds.top - 8;
  } else if (step.bottom > bounds.bottom - 8) {
    canvas.scrollTop += step.bottom - bounds.bottom + 8;
  }
}
