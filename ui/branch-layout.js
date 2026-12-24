import {branchName} from './goal-view.js';

function commonParent(paths) {
  let parent = paths[0];
  for (let path of paths.slice(1)) {
    while (path.depth > parent.depth) path = path.parent;
    while (parent.depth > path.depth) parent = parent.parent;
    while (path !== parent) {
      path = path.parent;
      parent = parent.parent;
    }
  }
  return parent;
}

// Lean's metavariable IDs distinguish two goals even if their printed targets
// are identical. A tactic may replace its goal with a fresh metavariable while
// transforming the very same branch, or act on more than one pending goal.
export function branchLayout(boundaries, count) {
  const root = {depth:0, key:'root'};
  let serial = 0;
  function child(parent, goal, index, siblings) {
    const uniqueName = goal.name && siblings.filter(other => other.name === goal.name).length === 1;
    return {parent, key:String(++serial), depth:parent.depth + 1,
      name:uniqueName ? goal.name : '', index, target:goal.target, context:goal.context?.join('\n')};
  }
  let paths = new Map();
  const rows = [];
  function align(goals) {
    return new Map(goals.map((g,i) => [g.id, paths.get(g.id) ||
      (goals.length === 1 ? root : child(root, g, i, goals))]));
  }
  for (let step = 0; step < count; step++) {
    const before = boundaries[step], after = boundaries[step+1];
    if (!before?.length) { rows.push(null); continue; }
    paths = align(before);
    let branch = paths.get(before[0].id);
    if (after) {
      const retained = new Set(after.map(g => g.id));
      const removed = before.filter(g => !retained.has(g.id));
      if (removed.length) branch = commonParent(removed.map(g => paths.get(g.id)));
      const fresh = after.filter(g => !paths.has(g.id));
      if (fresh.length && !removed.length) {
        // A new obligation was inserted alongside the unchanged focused goal.
        const children = after.filter(g => g.id === before[0].id || !paths.has(g.id));
        children.forEach((g,i) => paths.set(g.id, child(branch, g, i, children)));
      } else {
        fresh.forEach((g,i) => paths.set(g.id, fresh.length === 1 ? branch : child(branch, g, i, fresh)));
      }
      paths = new Map(after.map(g => [g.id, paths.get(g.id)]));
    }
    rows.push(branch);
  }
  const end = boundaries[count] || [];
  paths = align(end);
  return {rows, pending:end.map(g => paths.get(g.id))};
}

function heading(doc, path, level) {
  const title = doc.createElement('div');
  title.className = 'branch-heading';
  title.setAttribute('role','heading');
  title.setAttribute('aria-level',String(Math.min(6, path.depth + 2)));
  const name = doc.createElement('strong');
  const note = level.courseLocale === 'zh' && level.guide?.describe(path.target,path.context,path.name);
  name.textContent = note && level.initialGoals ? note.label :
    note ? '子目标 '+(path.index+1) : branchName(path.name, path.index);
  const goal = doc.createElement('code');
  goal.dir = 'ltr';
  goal.textContent = note ? note.text : '⊢ ' + path.target;
  title.append(name, goal);
  return title;
}

function mark(node, path) {
  if (path?.depth) {
    node.dataset.branchKey = path.key;
    node.dataset.branchDepth = String(path.depth);
    node.style.setProperty('--branch-depth',String(path.depth));
  } else {
    delete node.dataset.branchKey;
    delete node.dataset.branchDepth;
    node.style.removeProperty('--branch-depth');
  }
}

// Decorate existing rows in place so an async check preserves keyboard focus,
// parameter editors, drag listeners, and source-line ↔ brick indices.
export function createBranchView(host) {
  let known, painted;
  return (level, steps, boundaries) => {
    const first = host.firstElementChild;
    if (painted?.first === first && painted.steps === steps && painted.boundaries === boundaries && painted.level === level) return;
    painted = {first,steps,boundaries,level};
    if (known?.level !== level) known = null;
    if (boundaries) known = {level,steps,boundaries};

    let common = 0;
    while (common < steps.length && known?.steps[common]?.text === steps[common].text) common++;
    const usable = known ? known.boundaries.slice(0, common + 1) :
      level.initialGoals ? [level.initialGoals] : [];
    const {rows, pending} = branchLayout(usable, steps.length);
    const doc = host.ownerDocument;
    let previous;
    for (const [i,row] of Array.from(host.querySelectorAll('.step-row')).entries()) {
      const path = rows[i];
      row.querySelector('.branch-heading')?.remove();
      mark(row, path);
      if (path?.depth && path !== previous) row.prepend(heading(doc,path,level));
      previous = path;
    }
    for (const placeholder of host.querySelectorAll('.pending-branch')) placeholder.remove();
    const drop = host.querySelector('.drop-zone');
    if (!drop) return;
    mark(drop, pending[0]);
    pending.forEach((path,i) => {
      if (!path.depth || (!i && path === previous)) return;
      const placeholder = doc.createElement('div');
      placeholder.className = 'pending-branch';
      mark(placeholder,path);
      if (i) placeholder.dataset.waiting = 'true';
      placeholder.append(heading(doc,path,level));
      if (i) host.append(placeholder);
      else drop.before(placeholder);
    });
  };
}
