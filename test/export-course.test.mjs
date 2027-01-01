import assert from 'node:assert/strict';
import test from 'node:test';
import {browserModule} from '../scripts/export-course.mjs';

const level = (id, prelude) => ({id,title:id,prelude,blocks:[],hints:[],sourceUrl:'https://example.org/'+id,
  theoremHeader:'theorem brickChallenge : True := by',statement:'True',fixtures:{valid:['trivial'],invalid:['skip']}});
const sample = () => ({schemaVersion:1,id:'geometry',title:'Geometry',
  worlds:[{id:'first',title:'Basics',levels:[level('angles','def u := 1\n\n')]},
    {id:'next',title:'Properties',prerequisites:['first'],levels:[level('triangles','def u := 1\n\n\n\ntheorem t : True := True.intro')]}]});

test('the static module uses authored identifiers, prerequisite edges and byte-exact Lean environments',async()=>{
  const raw = sample();
  const compiled = await import('data:text/javascript;base64,'+Buffer.from(browserModule(raw)).toString('base64'));
  assert.deepEqual(compiled.levels.map(l=>l.prelude),raw.worlds.flatMap(w=>w.levels.map(l=>l.prelude)));
  assert.equal(compiled.levels[1].worldId,'next');
  assert.equal(compiled.levels[1].gameId,'geometry');
  assert.deepEqual(compiled.authoredCourse.graph.edges,[['first','next']]);
  assert.equal(compiled.levels[0].authoredCourse,compiled.levels[1].authoredCourse);
  assert.equal(compiled.sourceByLevel.get('angles'),'https://example.org/angles');
});

test('world prerequisites are validated independently of authoring order',()=>{
  const raw = sample();
  raw.worlds.reverse();
  assert.doesNotThrow(()=>browserModule(raw));
  raw.worlds[1].prerequisites=['next'];
  assert.throws(()=>browserModule(raw),/Cyclic/);
  raw.worlds[1].prerequisites=['missing'];
  assert.throws(()=>browserModule(raw),/Unknown prerequisite/);
});

test('worlds with the same display title keep their distinct IDs in the browser catalog', async () => {
  const raw = sample();
  raw.worlds[1].title = raw.worlds[0].title;
  const {levels} = await import('data:text/javascript;base64,'+Buffer.from(browserModule(raw)).toString('base64'));
  assert.deepEqual(levels.map(l=>l.world), ['first','next']);
  assert.deepEqual(levels.map(l=>l.worldTitle), ['Basics','Basics']);
});

test('an author gets a level-specific error for an unlabeled or unverified worked proof', () => {
  const raw = sample(), lesson = raw.worlds[0].levels[0];
  const solution = {title:{en:'Direct'}, note:{en:'Supply evidence.'}, proof:'trivial'};
  lesson.solutions = [solution];
  assert.doesNotThrow(() => browserModule(raw));
  solution.proof = 'sorry';
  assert.throws(() => browserModule(raw), /verified fixture in angles/);
  solution.proof = 'trivial';
  solution.note = {};
  assert.throws(() => browserModule(raw), /explanation.*angles/);
});

test('the exporter supplies shared captions for built-ins, even on old authored courses',async()=>{
  const raw=sample();
  raw.worlds[0].levels[0].blocks=[
    {id:'u',code:'use {arg}',label:'Give coordinates',args:[{label:'x',value:'x'}]},
    {id:'s',code:'simp',label:''},
    {id:'other',code:'customTool',label:'Custom tool'},
  ];
  const compiled=await import('data:text/javascript;base64,'+Buffer.from(browserModule(raw)).toString('base64'));
  const [use,simp,other]=compiled.levels[0].blocks;
  assert.deepEqual(use.labels,{zh:'给出',en:'Supply'});
  assert.deepEqual(simp.labels,{zh:'化简',en:'Simplify'});
  assert.equal(other.label,'Custom tool');
  assert.deepEqual(use.args,raw.worlds[0].levels[0].blocks[0].args);
});

test('standard tactics compile alongside custom blocks without reading solution terms',async()=>{
  const raw=sample();
  const first=raw.worlds[0].levels[0];
  first.tactics=['intro','exact','apply','have','rw','constructor','simp','use'];
  first.terms=['And.intro'];
  raw.library={theorems:[{id:'allowed',name:'And.left'},{id:'later',name:'And.right'}],
    levels:[{id:first.id,theorems:['allowed']}]};
  first.blocks=[{id:'custom',code:'trivial'}];
  const {levels}=await import('data:text/javascript;base64,'+Buffer.from(browserModule(raw)).toString('base64'));
  const [dynamic,legacy]=levels;
  const byId=id=>dynamic.blocks.find(b=>b.id===id);
  assert.equal(dynamic.composable,true);
  assert.equal(byId('intro-arg').argumentKind,'name');
  assert.deepEqual(byId('exact-arg').args,['And.intro','And.left']);
  assert.equal(byId('apply-arg').liveFacts,true);
  assert.equal(byId('rw-arg').selectLocation,true);
  assert.equal(byId('have-arg').argumentKind,'have');
  assert.equal(byId('custom').code,'trivial');
  assert.match(dynamic.prelude,/macro "use /);
  assert.equal(legacy.composable,undefined);
  assert.deepEqual(legacy.blocks,[]);
  first.tactics.push('exact');
  assert.throws(()=>browserModule(raw),/duplicate ID/);
});
