import { uiText } from '../i18n/ui.js';

export function setupLessonActions(details) {
  const doc = details.ownerDocument;
  const trigger = details.querySelector('summary');
  function close(restoreFocus) {
    if (!details.open) return;
    details.open = false;
    if (restoreFocus) trigger.focus({preventScroll:true});
  }
  // Dialogs that capture the active element must capture the visible summary,
  // before their own button click handler runs.
  details.addEventListener('click', event => {
    if (event.target.closest?.('button,a')) close(true);
  }, true);
  details.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  });
  function outside(event) {
    if (!details.contains(event.target)) close(details.contains(doc.activeElement));
  }
  details.addEventListener('toggle', () => {
    if (details.open) {
      doc.addEventListener('click', outside);
      doc.addEventListener('focusin', outside);
    } else {
      doc.removeEventListener('click', outside);
      doc.removeEventListener('focusin', outside);
    }
  });
}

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
  setupLessonActions(find('.lesson-more'));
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
    toolButton.setAttribute('aria-label', uiText(tools.hidden ? '展开工具箱' : '收起工具箱'));
    find('[data-tool-hint]').hidden = !tools.hidden || !hasToolHint;
  }
  function reflow() {
    const active = root.ownerDocument.activeElement;
    const compact = Boolean(narrow?.matches);
    if (wasNarrow !== compact) {
      if (compact) {
        navOpen = picker.contains(active);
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
    } else if (picker.nextElementSibling !== actions) {
      actions.before(picker);
    }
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

export function setupToolTabs(root, onShow) {
  const tabs = Array.from(root.querySelectorAll('[data-tool-tab]'));
  let active = 'tactics';
  function show(name) {
    active = name;
    for (const tab of tabs) {
      const selected = tab.dataset.toolTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      root.querySelector('#' + tab.getAttribute('aria-controls')).hidden = !selected;
    }
    onShow(name);
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => show(tab.dataset.toolTab));
    tab.addEventListener('keydown', event => {
      const positions = {ArrowRight:(index + 1) % tabs.length,
        ArrowLeft:(index + tabs.length - 1) % tabs.length, Home:0, End:tabs.length - 1};
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      const target = tabs[positions[event.key]];
      show(target.dataset.toolTab);
      target.focus();
    });
  });
  return {show, get active() { return active; }};
}
