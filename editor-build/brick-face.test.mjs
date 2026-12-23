import assert from 'node:assert/strict';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {JSDOM} from 'jsdom';
import {mountGame} from '../ui/game.js';

function studio(t) {
  const dom=new JSDOM('<main></main>',{url:'https://example.test/',pretendToBeVisual:true});
  const w=dom.window;
  for (const name of ['window','document','localStorage','location','history','navigator','HTMLElement',
    'Node','Event','CustomEvent','MutationObserver','requestAnimationFrame','cancelAnimationFrame','getComputedStyle']) {
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value:w[name],configurable:true});
    t.after(()=>old ? Object.defineProperty(globalThis,name,old) : delete globalThis[name]);
  }
  t.after(()=>w.close());
  return {root:document.querySelector('main'),w};
}

test('block walkthroughs need two clicks, never edit the proof and reset on a move',async t=>{
  const {root}=studio(t);
  const $=s=>root.querySelector(s);
  const level={id:'test-1',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    guidedPractice:true,statement:'∀ n : Nat, n = n',context:[],blocks:[
      {id:'intro',code:'intro {arg}',argumentKind:'name',label:'Introduce',args:['n','k']},
      {id:'rfl',code:'rfl',label:'Reflexivity'},
    ],
    stepHelp:()=>({reason:'Consider arbitrary n.',example:'intro n',
      operation:{op:'intro',steps:['Choose a variable.','Click Introduce.'],command:'intro n'}})};
  let checks=0;
  mountGame(root,{siteId:'test',levels:[level],checkProof:async()=>{
    checks++;
    return {ok:false,incomplete:true,diagnostics:[],goalStates:[{target:'n = n',context:['n : Nat']}]};
  }});
  assert.equal($('.hint-card'),null);
  $('[data-help]').click();
  assert.equal($('.hint-body').textContent,'Consider arbitrary n.');
  assert.equal($('.operation-guide,.operation-target'),null);
  assert.doesNotMatch($('.hint-card').textContent,/Choose a variable|intro n/);
  $('.operation-toggle').click();
  assert.equal($('.operation-target').dataset.proofOp,'intro');
  assert.match($('.operation-guide').textContent,/Choose a variable.*Click Introduce/);
  assert.doesNotMatch($('.hint-card').textContent,/intro n/);
  $('.locate-operation').click();
  $('.operation-toggle').click();
  assert.ok($('.hint-body') && !$('.operation-target,.operation-guide'));
  $('[data-help]').click();
  assert.equal($('.hint-card'),null);
  $('[data-help]').click();
  $('.operation-toggle').click();
  assert.equal(checks,0);
  assert.equal($('.step-row'),null);
  $('.operation-target .palette-piece').click();
  assert.equal($('.hint-card,.operation-target'),null);
  for(let i=0;i<100&&!checks;i++) await delay(10);
  assert.equal(checks,1);
});

test('the entire palette brick adds once, without stealing controls or a drag',async t=>{
  const {root,w}=studio(t);
  const get=selector=>root.querySelector(selector);
  const level={id:'test-1',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:'∀ n : Nat, n = n',context:[],blocks:[
      {id:'intro',code:'intro {arg}',argumentKind:'name',label:'Introduce',args:['n','k']},
      {id:'cases',code:'interval_cases {arg}',argumentKind:'interval',label:'Interval',args:[]},
      {id:'rw',code:'rw {arg}',label:'Rewrite',args:['[h]']},
      {id:'rfl',code:'rfl',label:'Refl'},
    ]};
  const calls=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async(_,source)=>{
    calls.push(source);
    return {ok:false,incomplete:true,diagnostics:[],goalStates:[{id:'a',target:'k = k',context:['k : Nat']}]};
  }});
  const source=()=>JSON.parse(localStorage.getItem('lean4bricks.test.v1')).drafts[level.id]?.source || '';
  const waitForCheck=async expected=>{
    for (let n=0;n<100 && calls.at(-1)!==expected;n++) await delay(10);
    assert.equal(calls.at(-1),expected);
    assert.equal(source(),expected);
  };
  const menu=get('.palette-entry select.name-choice');
  const face=menu.closest('.name-piece');
  const inactive=get('.palette-entry .interval-variable').closest('.name-piece');
  assert.ok(inactive.querySelector('button').disabled);
  inactive.click();
  inactive.querySelector('.tactic-trigger').click();
  get('.palette-entry .rewrite-disclosure').click();
  get('.palette-entry .rewrite-rule-select').click();
  menu.click();
  menu.value='k';
  menu.dispatchEvent(new Event('change',{bubbles:true}));
  face.dispatchEvent(new w.MouseEvent('click',{bubbles:true,button:2}));
  assert.equal(source(),'');
  face.click();
  face.click(); // The second click arrives while the first is being checked.
  await waitForCheck('intro k');
  get('.palette-entry .rewrite-palette-title').click();
  await waitForCheck('intro k\nrw [h]');
  const last=get('[data-palette]').lastElementChild;
  last.querySelector('.piece-caption').click();
  await waitForCheck('intro k\nrw [h]\nrfl');
  const transfers=new Map();
  const transfer={setData:(key,value)=>transfers.set(key,value),getData:key=>transfers.get(key)};
  function send(target,type){
    const event=new Event(type,{bubbles:true,cancelable:true});
    Object.defineProperty(event,'dataTransfer',{value:transfer});
    target.dispatchEvent(event);
  }
  const button=last.querySelector('.palette-piece');
  send(button,'dragstart');
  assert.equal(source(),'intro k\nrw [h]\nrfl');
  send(get('.drop-zone'),'drop');
  send(button,'dragend');
  await waitForCheck('intro k\nrw [h]\nrfl\nrfl');
  assert.equal(calls.length,4);
});

test('apply destination respects live hypotheses, assisted modes and editable saved rows',async t=>{
  const {createApplyLocation}=await import('../ui/apply-location.js');
  const dom=new JSDOM('<main></main>'); t.after(()=>dom.window.close());
  const doc=dom.window.document;
  const context=['x : Nat','hp : prime x','fq : x = 2'];
  const level={propositionHeads:['prime']};
  const block={id:'a',code:'apply {arg}',args:['primeFactors','Eq.symm'],applyAt:true};
  const set=(node,value)=>{node.value=value;node.dispatchEvent(new dom.window.Event('change'));};
  const ruleSelect=(term,choose)=>{
    const s=doc.createElement('select');
    for(const name of block.args) s.add(new dom.window.Option(name,name));
    s.value=term;
    s.addEventListener('change',()=>choose(s.value));
    return s;
  };
  for(const assisted of [false,true]){
    let next;
    const field=createApplyLocation(doc,{block,level,initial:'primeFactors',palette:true,assisted,ruleSelect,onChange:s=>{next=s;}});
    field.update(context);
    const at=field.node.querySelector('.apply-location'),rule=field.node.querySelector('.apply-rule');
    assert.deepEqual([...at.options].map(o=>o.value),['⊢','hp','fq']);
    set(at,'hp');
    assert.equal(rule.hidden,false);
    assert.equal(next.text,'apply primeFactors at hp');
    set(rule,'Eq.symm');
    set(at,'fq');
    assert.equal(next.text,'apply Eq.symm at fq');
    field.update(undefined);
    assert.equal(at.value,'fq');
    field.update(['new : x = 2']);
    assert.equal(at.value,'⊢');
    assert.equal(rule.hidden,assisted);
    assert.equal(next?.text,assisted?undefined:'apply Eq.symm');
  }
  const row=createApplyLocation(doc,{block,level,initial:'primeFactors at hp',palette:false,ruleSelect,onChange:()=>assert.fail('unexpected change')});
  row.update([]);
  assert.equal(row.node.querySelector('.apply-location').value,'hp');
});

test('standard captions and changing witness types agree in the palette and the placed step',async t=>{
  const {root}=studio(t);
  const {configureUI}=await import('../i18n/ui.js');
  configureUI('zh');
  const $=s=>root.querySelector(s);
  const initial={target:'∃ k : Nat, ∃ m : Int, k = 1',context:[]};
  const next={target:'∃ m : Int, 1 = 1',context:[]};
  const level={id:'two',gameId:'math',gameTitle:'Math',title:'Two',world:'Test',statement:initial.target,context:[],
    blocks:[{id:'u',code:'use {arg}',label:'给出周期',labels:{zh:'给出分子'},args:['1']},
      {id:'s',code:'simp',label:'化简坐标式'}]};
  mountGame(root,{levels:[level],siteId:'test',checkProof:async()=>({
    ok:false,incomplete:true,diagnostics:[],goalStates:[next],stepGoals:[[initial],[next]]})});
  assert.equal($('.palette-entry .piece-caption').textContent,'给出');
  assert.equal($('.palette-entry .witness-type').textContent,'自然数 k');
  assert.equal($('[data-proof-op=simp] .piece-caption').textContent,'化简');
  $('.palette-piece').click();
  for(let i=0;i<100 && $('.palette-entry .witness-type').textContent!=='整数 m';i++) await delay(10);
  assert.equal($('.palette-entry .witness-type').textContent,'整数 m');
  assert.equal($('.step-title strong').textContent,'给出');
  assert.equal($('.step-row .witness-type').textContent,'自然数 k');
  assert.equal($('.step-row pre').textContent,'use 1');
});

test('exact keeps the selected hypothesis and both choices on the placed brick',async t=>{
  const {root}=studio(t);
  const {configureUI}=await import('../i18n/ui.js');
  configureUI('zh');
  const $=s=>root.querySelector(s);
  const initial={target:'P',context:['P Q : Prop','h1 : Q','h2 : P']};
  const level={id:'cite',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:initial.target,context:initial.context,blocks:[
      {id:'e',code:'exact {arg}',args:[],liveFacts:true},
    ]};
  const submissions=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async(_,source)=>{
    submissions.push(source);
    return {ok:true,diagnostics:[],goalStates:[],stepGoals:[[initial],[]]};
  }});
  const trigger='.theorem-trigger';
  assert.equal($('.palette-entry .piece-caption').textContent,'直接引用');
  assert.equal($('.palette-entry '+trigger).textContent,'选择假设或定理…');
  $('.palette-entry '+trigger).click();
  assert.ok($('[data-value="输入 Lean 表达式…"]'));
  $('[data-value=h2]').click();
  assert.equal($('.palette-entry '+trigger).textContent,'h2');
  assert.equal($('.palette-code').textContent,'exact h2');
  $('.palette-piece').click();
  for(let i=0;i<100&&!submissions.length;i++) await delay(10);
  assert.deepEqual(submissions,['exact h2']);
  assert.equal($('.step-title strong').textContent,'直接引用');
  assert.equal($('.step-row '+trigger).textContent,'h2');
  assert.equal($('.step-row pre').textContent,'exact h2');
  $('.step-row '+trigger).click();
  assert.ok($('[data-value=h1]'));
  assert.ok($('[data-value=h2]'));
  assert.match($('.theorem-preview').textContent,/h2 : P/);
  assert.equal(document.querySelector('.argument-dialog'),null);
  $('[data-value=h1]').click();
  assert.equal($('.step-row '+trigger).textContent,'h1');
  assert.equal($('.step-row pre').textContent,'exact h1');
  $('.step-row '+trigger).click();
  $('[data-value="输入 Lean 表达式…"]').click();
  const dialog=document.querySelector('.argument-dialog');
  assert.ok(dialog);
  const input=dialog.querySelector('input');
  input.value='id h2';
  input.dispatchEvent(new Event('input'));
  dialog.querySelector('.argument-actions button:last-child').click();
  assert.equal($('.step-row '+trigger).textContent,'id h2');
  assert.equal($('.step-row pre').textContent,'exact id h2');
});

test('a restored exact row uses the facts at that step without changing the proof',async t=>{
  const {root}=studio(t);
  const $=s=>root.querySelector(s);
  const initial={target:'P → P',context:['P : Prop']};
  const next={target:'P',context:['P : Prop','givenP : P']};
  const level={id:'restored',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:initial.target,context:initial.context,blocks:[
      {id:'i',code:'intro {arg}',argumentKind:'name',args:['givenP']},
      {id:'e',code:'exact {arg}',args:[],liveFacts:true},
    ]};
  const source='intro givenP\nexact givenP';
  const key='lean4bricks.test.v1';
  localStorage.setItem(key,JSON.stringify({drafts:{restored:{source}}}));
  const submissions=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async(_,body)=>{
    submissions.push(body);
    return {ok:true,diagnostics:[],goalStates:[],stepGoals:[[initial],[next],[]]};
  }});
  for(let i=0;i<100&&!submissions.length;i++) await delay(10);
  assert.deepEqual(submissions,[source]);
  assert.equal($('.step-row[data-proof-op=exact] .theorem-trigger').textContent,'givenP');
  assert.equal($('.step-row select[data-theorem=exact]').value,'givenP');
  assert.equal($('.step-row select[data-theorem=exact] option:checked').title,'P');
  assert.equal(JSON.parse(localStorage.getItem(key)).drafts.restored.source,source);
});
