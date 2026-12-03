import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {levels} from '../course/levels.js';
import {courseLanguages, loadCourseLocale, localizeLevel} from '../i18n/courses/index.js';
import {renderLessonReading, renderNotesText} from '../i18n/courses/notes.js';

const read = async url => JSON.parse(await readFile(url,'utf8'));

class TestElement {
  constructor(ownerDocument, tag) { this.ownerDocument=ownerDocument; this.tag=tag; this.children=[]; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=children; }
  setAttribute(name,value) { this[name]=value; }
  set textContent(value) { this.children=[value]; }
  get textContent() { return this.children.map(child => typeof child === 'string' ? child : child.textContent).join(''); }
}
const doc = {createElement:tag=>new TestElement(doc,tag)};

test('every upstream NNG level has an inline lesson in each course locale and every world has an introduction', async () => {
  for (const lang of courseLanguages) {
    const pack = await loadCourseLocale(lang,read);
    const course = levels.filter(l=>(l.gameId || 'nng') === 'nng' && pack.structure.levels[l.id]);
    const host = doc.createElement('div');
    assert.equal(course.length,79);
    let worlds = 0;
    for (const raw of course) {
      const level = localizeLevel(raw,pack);
      const n = level.originalLesson;
      assert.equal(renderLessonReading(host,level,lang),true,level.id);
      assert.equal(host.children[0].tag,'section');
      if (['en','zh'].includes(lang) && n.intro) assert.ok(n.readingIntro || !n.fallbackFields.includes('intro'),level.id);
      if (n.firstInWorld) { assert.ok(n.worldIntro); worlds++; }
    }
    assert.equal(worlds,9);
  }
});

test('changing levels resets the reading and does not reveal answers from source notes', async () => {
  const pack = await loadCourseLocale('zh',read);
  const level = id=>localizeLevel(levels.find(l=>l.id===id),pack);
  const first = level('tutorial-1'), host = doc.createElement('div');
  first.originalLesson.conclusion='UNRELEASED CONCLUSION';
  first.originalLesson.hints=[{text:'HIDDEN REFERENCE PROOF'}];
  renderLessonReading(host,first,'zh');
  const panel = host.children[0];
  renderLessonReading(host,first,'zh');
  assert.equal(host.children[0],panel);
  assert.match(host.textContent,/自反性/u);
  assert.doesNotMatch(host.textContent,/“开始”按钮/u);
  assert.match(first.originalLesson.worldIntro,/“开始”按钮/u);
  assert.doesNotMatch(host.textContent,/UNRELEASED|HIDDEN REFERENCE PROOF/);
  renderLessonReading(host,level('tutorial-3'),'zh');
  assert.notEqual(host.children[0],panel);
  assert.match(host.textContent,/每个自然数.*后继/u);
  renderLessonReading(host,level('tutorial-5'),'zh');
  assert.match(host.textContent,/add_zero/);
  const en = await loadCourseLocale('en',read);
  renderLessonReading(host,localizeLevel(levels.find(l=>l.id==='addition-1'),en),'en');
  assert.match(host.textContent,/original game’s control names/);
});

test('the reader formats inline and display maths and preserves code and literal HTML', () => {
  const host = doc.createElement('div');
  renderNotesText(host,'$a \\times b$ and $x^{n+1}$\n\n$$x \\leq y$$\n\n```lean\nrw [← h]\n```\n\n<img src=x onerror=x>');
  assert.equal(host.children[0].textContent,'a × b and xn+1');
  assert.equal(host.children[0].children.at(-2).children[1].tag,'sup');
  assert.equal(host.children[1].children[1].className,'lesson-math display');
  assert.equal(host.children[2].children[0].textContent,'rw [← h]');
  assert.equal(host.children[3].textContent,'<img src=x onerror=x>');
});

test('the expanded addition lesson starts with the induction passage and its own worked goal', async () => {
  for (const lang of ['zh','en']) {
    const resources = await loadCourseLocale(lang,read);
    for (const id of ['addition-1','addition-4']) {
      const level = localizeLevel(levels.find(l=>l.id===id),resources);
      const host = doc.createElement('div');
      assert.equal(renderLessonReading(host,level,lang),true);
      const [panel] = host.children;
      assert.equal(panel.tag,'section');
      const firstSection = panel.children[1].children[0];
      assert.equal(firstSection.tag,'section');
      assert.equal(firstSection.children[0].textContent,lang==='zh' ? '什么是数学归纳法？' : 'What is mathematical induction?');
      assert.match(firstSection.textContent, id==='addition-1' ? /hd : 0 \+ d = d/ : /hd : a \+ b \+ d = a \+ \(b \+ d\)/);
    }
  }
});

test('Lean multiplication survives in prose alongside emphasized words', () => {
  const host = doc.createElement('div');
  renderNotesText(host,'2 * y = 2 * (x + 7), x*y=z*w. The *goal* is **`x * y`**.');
  const paragraph = host.children[0];
  assert.equal(paragraph.textContent,'2 * y = 2 * (x + 7), x*y=z*w. The goal is x * y.');
  assert.equal(paragraph.children.filter(x=>x.tag==='em').length,1);
  assert.equal(paragraph.children.find(x=>x.tag==='strong').children[1].tag,'code');
});
