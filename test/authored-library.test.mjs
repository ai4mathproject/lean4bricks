import assert from 'node:assert/strict';
import test from 'node:test';
import {attachCourseLibrary} from '../ui/reference/course-library.js';
import {levelReference} from '../ui/reference/index.js';
import {applicationTemplate} from '../ui/application-choices.js';
import {describeRewrite} from '../ui/rewrite-direction.js';
import {levelTactics} from '../ui/tactic-guide.js';

const basic = {id:'start',world:'Book',title:'Intro',blocks:[{id:'normalize',code:'polish'}],prelude:'',fixtures:{valid:['polish']}};
const advanced = {...basic,id:'next'};
const library = {
  theorems:[{id:'unpack',signature:'unpack : ∀ x : Box, pack x = x',declaration:'unpack (x : Box) : pack x = x',
    origin:'start', meaning:{en:'Unwrap a box.',zh:'打开盒子。'},rewrite:{params:['x'],left:'pack x',right:'x'}}],
  definitions:[{id:'box',label:'Box',signature:'Box : Type',origin:'start',meaning:{en:'A container.'}}],
  tactics:[{id:'polish',example:'polish',origin:'start',meaning:{en:'Use the course tactic.',fr:'Normaliser la boîte.'}}],
  levels:[{id:'start',definitions:['box'],proves:'unpack'}, {id:'next',theorems:['unpack'],definitions:['box']}],
  rewritePractice:'next',
};

test('a course owns its inventory, equation schemas, tactic documentation and examples', () => {
  const authored = attachCourseLibrary([basic,advanced], library, 'boxes');
  const intro=levelReference(authored[0],authored,undefined,'zh'), lesson=levelReference(authored[1],authored,undefined,'zh');
  assert.deepEqual(intro.theorems,[]);
  assert.equal(intro.definitions[0].description,'A container.');
  assert.equal(intro.definitions[0].descriptionLang,'en');
  assert.equal(lesson.theorems[0].description,'打开盒子。');
  assert.equal(lesson.theorems[0].origin,'start');
  assert.deepEqual(lesson.examples,[]);
  assert.equal(levelTactics(authored[0],authored,'fr').get('polish').description,'Normaliser la boîte.');
  assert.deepEqual(describeRewrite('rw [← unpack]',authored[1]).rules[0].sides,['?x','pack ?x']);
  assert.equal(applicationTemplate({code:'exact unpack {arg}'},authored[1]), 'exact unpack ?x');
  assert.equal(applicationTemplate({code:'exact unpack {arg}'},authored[0]), 'exact unpack ?arg');
});

test('authored levels never inherit demo content, even under a colliding level ID', () => {
  const [level]=attachCourseLibrary([{...basic,id:'addition-5'}],undefined,'unrelated');
  assert.deepEqual(levelReference(level,[level]).theorems,[]);
  assert.deepEqual(levelReference(level,[level]).definitions,[]);
  assert.equal(applicationTemplate({code:'exact and_intro {arg}'},level),'exact and_intro ?arg');
});

test('qualified Lean names can have course-local IDs and rewrite templates', () => {
  const entry = {...library.theorems[0], id:'unwrap-box', name:'Boxes.unpack'};
  const course = {...library,theorems:[entry],levels:[{id:'next',theorems:['unwrap-box']}]};
  const [,level] = attachCourseLibrary([basic,advanced],course,'boxes');
  assert.equal(level.referencePage.theorems[0].name, 'Boxes.unpack');
  assert.deepEqual(describeRewrite('rw [Boxes.unpack b]',level).rules[0].sides,['pack b','b']);
});

test('authors get build errors for duplicate entries, missing references or prematurely unlocked answers', () => {
  const levels=[basic,advanced];
  assert.throws(()=>attachCourseLibrary(levels,{...library,levels:[{id:'next',theorems:['missing']}]},'boxes'),/Unknown library entry/);
  assert.throws(()=>attachCourseLibrary(levels,{...library,levels:[{id:'start',proves:'unpack',theorems:['unpack']}]},'boxes'),/own theorem/);
  assert.throws(()=>attachCourseLibrary(levels,{...library,levels:[{id:'outside'}]},'boxes'),/Invalid library page/);
  assert.throws(()=>attachCourseLibrary(levels,{...library,rewritePractice:'missing'},'boxes'),/rewrite practice/);
});
