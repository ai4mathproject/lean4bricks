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

test('changing an apply destination preserves the selected theorem and editable saved rows',async t=>{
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
  let next;
  const field=createApplyLocation(doc,{block,level,initial:'primeFactors',palette:true,ruleSelect,onChange:s=>{next=s;}});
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
  assert.equal(rule.hidden,false);
  assert.equal(next.text,'apply Eq.symm');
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
  assert.equal($('.palette-entry .piece-caption').textContent,'恰好是');
  assert.equal($('.palette-entry '+trigger).textContent,'选择假设或定理…');
  $('.palette-entry '+trigger).click();
  assert.ok($('[data-value="输入 Lean 表达式…"]'));
  $('[data-value=h2]').click();
  assert.equal($('.palette-entry '+trigger).textContent,'h2');
  assert.equal($('.palette-code').textContent,'exact h2');
  $('.palette-piece').click();
  for(let i=0;i<100&&!submissions.length;i++) await delay(10);
  assert.deepEqual(submissions,['exact h2']);
  assert.equal($('.step-title strong').textContent,'恰好是');
  assert.equal($('.step-row '+trigger).textContent,'h2');
  assert.equal($('.step-row pre').textContent,'exact h2');
  $('.step-row '+trigger).click();
  assert.ok($('[data-value=h1]'));
  assert.ok($('[data-value=h2]'));
  assert.equal($('[data-value=h2]').title,'h2 : P');
  assert.equal($('.theorem-picker'),null);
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
  assert.equal($('.step-row '+trigger).textContent,'id');
  assert.equal($('.step-row .term-part-pick').textContent,'h2');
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

for (const difficulty of ['easy','hard']) test(difficulty+' keeps editable fact pickers, with matches only on request in Easy',async t=>{
  const {root}=studio(t);
  const {configureUI}=await import('../i18n/ui.js');
  configureUI('zh');
  const $=s=>root.querySelector(s);
  const initial={target:'Q',context:['P Q : Prop','hp : P','imp : P → Q']};
  const next={target:'P',context:initial.context};
  const level={id:'logic',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:initial.target,context:initial.context,blocks:[
      {id:'a',code:'apply {arg}',args:['imp','hp'],applyAt:true},
      {id:'e',code:'exact {arg}',args:[],liveFacts:true},
      {id:'s',code:'simp at {arg}',args:['⊢'],argumentKind:'location'},
    ]};
  const probes=[], checks=[];
  const storage='lean4bricks.test.v1';
  localStorage.setItem(storage,JSON.stringify({difficulties:{logic:difficulty}}));
  mountGame(root,{siteId:'test',levels:[level],checkProof:async(_,source)=>{
    checks.push(source);
    return {ok:false,incomplete:true,diagnostics:[],goalStates:[next],stepGoals:[[initial],[next]]};
  },checkApplicationMatches:async(_l,prefix,term,options)=>{
    probes.push({prefix,term,options});
    return {available:true,matches:[]};
  },checkApplicableRules:async(_l,prefix,rules)=>{
    probes.push({prefix,rules});
    return {available:true,applicable:rules.filter(r=>r==='apply imp' || r==='exact hp' || r==='apply imp at hp')};
  }});
  const entry=op=>$('.palette-entry[data-proof-op='+op+']');
  const open=op=>{
    const btn=entry(op).querySelector('.theorem-trigger:not([hidden])');
    assert.ok(btn && !btn.disabled,op+' picker');
    btn.click();
    if(difficulty==='easy') $('.term-advanced').click();
    assert.ok($('[data-value=hp]'));
    assert.ok($('[data-value=imp]'));
    assert.equal(!!$('.theorem-check'),difficulty==='easy');
  };
  const wait=async predicate=>{
    for(let i=0;i<100&&!predicate();i++) await delay(10);
    assert.ok(predicate());
  };
  await delay(0);
  for(const op of ['exact','apply']){
    assert.ok(entry(op).querySelector('.palette-piece').disabled);
    assert.equal(entry(op).querySelector('.palette-code').textContent,op);
    assert.equal(entry(op).querySelectorAll('.theorem-trigger:not([hidden])').length,1);
  }
  open('apply');
  assert.deepEqual(probes,[]);
  if(difficulty==='easy') {
    $('.theorem-check').click();
    await wait(()=>$('[data-value=imp].theorem-match'));
    assert.equal($('[data-value=hp]').textContent,'hp');
    assert.ok(entry('apply').querySelector('.palette-piece').disabled);
    assert.deepEqual(checks,[]);
  }
  $('[data-value=imp]').click();
  const at=entry('apply').querySelector('.apply-location');
  const choose=val=>{at.value=val;at.dispatchEvent(new Event('change',{bubbles:true}));};
  choose('hp');
  assert.equal(entry('apply').querySelector('.palette-code').textContent,'apply imp at hp');
  if(difficulty==='easy'){
    open('apply');
    $('.theorem-check').click();
    await wait(()=>$('[data-value=imp].theorem-match'));
    assert.ok(probes.at(-1).rules.includes('apply imp at hp'));
    $('.theorem-close').click();
  }
  choose('⊢');
  assert.equal(entry('apply').querySelector('.palette-code').textContent,'apply imp');
  entry('apply').querySelector('.brick-face').click();
  await wait(()=>checks.length);
  assert.equal($('.step-row .theorem-trigger:not([hidden])').textContent,'imp');
  open('exact');
  if(difficulty==='easy') {
    $('.theorem-check').click();
    await wait(()=>$('[data-value=hp].theorem-match'));
    assert.equal(probes.at(-1).prefix,'apply imp');
  }
  $('[data-value=hp]').click();
  assert.equal(entry('exact').querySelector('.palette-code').textContent,'exact hp');
  if(difficulty==='hard') assert.deepEqual(probes,[]);
  const simp=entry('simp').querySelector('.simp-location');
  simp.value='hp';simp.dispatchEvent(new Event('change',{bubbles:true}));
  $('input[data-difficulty][value='+(difficulty==='easy'?'hard':'easy')+']').click();
  assert.equal(entry('simp').querySelector('.palette-code').textContent,'simp at hp');
  assert.equal($('.step-row .theorem-trigger:not([hidden])').textContent,'imp');
  assert.deepEqual(checks,['apply imp']);
});

for(const difficulty of ['easy','hard']) test(difficulty+' respects explicit reverse operands and never chooses the first rewrite',async t=>{
  const {root}=studio(t);
  const {configureUI}=await import('../i18n/ui.js');
  configureUI('zh');
  const $=s=>root.querySelector(s);
  const level={id:'cancel',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:'a = b',context:['a b n : Nat','h : n + a = n + b'],
    prelude:'theorem undoAdd (n x : Nat) : n + x - n = x := Nat.add_sub_cancel_left n x',
    priorTheorems:[{name:'undoAdd',label:'先加再减',declaration:'undoAdd (n x : Nat) : n + x - n = x'}],
    blocks:[{id:'rw',code:'rw {arg}',args:['[← undoAdd n a]','[undoAdd]'],selectLocation:true}]};
  localStorage.setItem('lean4bricks.test.v1',JSON.stringify({difficulties:{cancel:difficulty}}));
  const checked=[], matches=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async()=>{},
    checkRewriteMatches:async(...args)=>{matches.push(args);return {available:true,matches:[]};},
    checkApplicableRules:async(_l,_p,rules)=>{
      checked.push(rules);
      return {available:true,applicable:['rw [← undoAdd n a] at h']};
    }});
  const rule=$('.rewrite-rule-select');
  const at=$('.rewrite-location');
  const code=()=>$('.palette-code').textContent;
  assert.ok($('.palette-piece').disabled);
  assert.equal(code(),'rw');
  at.value='h';at.dispatchEvent(new Event('change',{bubbles:true}));
  assert.ok($('.palette-piece').disabled);
  rule.nextElementSibling.click();
  const item='[data-value="rw [← undoAdd n a]"]';
  assert.ok($(item));
  assert.ok($('[data-value="rw [h]"]'));
  await delay(0);
  assert.deepEqual(matches,[]);
  assert.deepEqual(checked,[]);
  if(difficulty==='easy'){
    $('.term-advanced').click();
    $('.theorem-check').click();
    await delay(0);
    assert.ok(checked[0].includes('rw [← undoAdd n a] at h'));
    assert.ok($(item).classList.contains('theorem-match'));
    assert.ok($('.palette-piece').disabled);
  } else assert.equal($('.theorem-check'),null);
  $(item).click();
  assert.equal(code(),'rw [← undoAdd n a] at h');
  at.value='⊢';at.dispatchEvent(new Event('change',{bubbles:true}));
  assert.equal(code(),'rw [← undoAdd n a]');
  assert.equal($('.palette-piece').disabled,false);
  await delay(0);
  assert.deepEqual(matches,[]);
});

test('Easy checks simplification locations without changing them, and a switch to Hard cancels late hints',async t=>{
  const {root}=studio(t);
  const {configureUI}=await import('../i18n/ui.js');
  configureUI('zh');
  const $=s=>root.querySelector(s);
  const level={id:'focus',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:'m = n',context:['n m : Nat','h : 0 + n = m'],
    blocks:[{id:'s',code:'simp at {arg}',args:['⊢'],argumentKind:'location',simpExpressions:['0 + n']}]};
  const pending=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async()=>assert.fail('preview changed the proof'),
    checkApplicableRules:(_l,prefix,rules,{signal})=>new Promise(resolve=>pending.push({rules,prefix,signal,resolve}))});
  const mode=value=>$('input[data-difficulty][value='+value+']').click();
  mode('easy');
  assert.equal(pending.length,0);
  $('.simp-check').click();
  assert.deepEqual(pending[0].rules,['simp','simp at h','conv at h in (0 + n) => simp']);
  pending[0].resolve({available:true,applicable:['simp at h']});
  await delay(0);
  assert.match($('.theorem-check-status').textContent,/可以化简 h/);
  assert.equal($('.simp-location').value,'⊢');
  assert.equal($('.palette-code').textContent,'simp');
  mode('hard');
  assert.equal($('.simp-check'),null);
  assert.equal($('.theorem-check-status'),null);
  mode('easy');
  $('.simp-check').click();
  const location=$('.simp-location');
  location.value=pending[1].rules.at(-1);
  location.dispatchEvent(new Event('change',{bubbles:true}));
  mode('hard');
  assert.ok(pending[1].signal.aborted);
  pending[1].resolve({available:true,applicable:['simp']});
  await delay(0);
  assert.equal($('.theorem-check-status'),null);
  assert.equal($('.palette-code').textContent,'conv at h in (0 + n) => simp');
  assert.equal($('.step-row'),null);
});

test('Hard preserves named arguments and does not call the candidate search',async t=>{
  const {root}=studio(t);
  const $=s=>root.querySelector(s);
  const level={id:'args',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:'a = c',context:['a b c : Nat'],priorTheorems:[
      {name:'trans',label:'等式传递',declaration:'trans (middle : Nat) : a = middle → middle = c → a = c'}],
    blocks:[{id:'app',code:'apply {arg}',args:['trans'],applyAt:true}]};
  const probes=[];
  mountGame(root,{siteId:'test',levels:[level],checkProof:async()=>assert.fail('selecting is not submitting'),
    checkApplicationMatches:async(...args)=>{probes.push(args);return null;}});
  $('input[data-difficulty][value=hard]').click();
  $('.theorem-trigger').click();
  $('[data-value=trans]').click();
  assert.equal($('.palette-code').textContent,'apply trans');
  assert.equal($('.application-manual').hidden,true);
  $('.application-query').click();
  const value=$('.application-value');
  assert.equal(value.value,'');
  assert.equal($('.application-binder').value,'middle');
  value.value='b';
  value.dispatchEvent(new Event('input'));
  $('.application-set').click();
  assert.equal($('.palette-code').textContent,'apply trans (middle := b)');
  assert.equal($('.apply-rule').value,'trans (middle := b)');
  assert.deepEqual(probes,[]);
  assert.equal($('.step-row'),null);
});

test('a late Easy check cannot mark a reopened menu or affect a Hard step',async t=>{
  const {root}=studio(t);
  const $=s=>root.querySelector(s);
  const level={id:'facts',gameId:'test',gameTitle:'Test',title:'Test',world:'Test',
    statement:'P',context:['P : Prop','hp : P'],blocks:[{id:'e',code:'exact {arg}',args:[],liveFacts:true}]};
  const pending=[];
  mountGame(root,{siteId:'test',levels:[level],checkApplicableRules:(_l,prefix,rules,{signal})=>
    new Promise(resolve=>pending.push({resolve,signal})),checkProof:async()=>assert.fail('unexpected edit')});
  $('input[data-difficulty][value=easy]').click();
  $('.theorem-trigger').click();
  $('.term-advanced').click();
  $('.theorem-check').click();
  $('.theorem-close').click();
  assert.equal(pending[0].signal.aborted,true);
  $('.theorem-trigger').click();
  $('.term-advanced').click();
  pending[0].resolve({available:true,applicable:['exact hp']});
  await delay(0);
  assert.equal($('.theorem-match'),null);
  $('.theorem-check').click();
  pending[1].resolve({available:false});
  await delay(0);
  assert.equal($('.theorem-check').disabled,false);
  assert.ok($('[data-value=hp]'));
  $('.theorem-check').click();
  $('input[data-difficulty][value=hard]').click();
  assert.equal(pending[2].signal.aborted,true);
  pending[2].resolve({available:true,applicable:['exact hp']});
  await delay(0);
  $('.theorem-trigger').click();
  $('.term-advanced').click();
  assert.equal($('.theorem-check'),null);
  assert.equal($('.theorem-match'),null);
  assert.equal($('.palette-piece').disabled,true);
});

test('contextual exact expands nested slots and accepts a student-chosen local',async t=>{
  const {tacticToolbox}=await import('../ui/tactic-toolbox.js');
  const {root,w}=studio(t);
  const $=s=>root.querySelector(s);
  const context=['P Q R : Prop','f : P → Q','g : Q → R'];
  const level=tacticToolbox({id:'chain',gameId:'test',gameTitle:'Demo',title:'Chain',world:'W',
    authoredCourse:{graph:{source:'https://example.org/game'}},statement:'P → R',context,blocks:[],tactics:['intro','apply','exact','constructor','have','rw','simp','use','cases','induction','rfl']});
  let proof='';
  mountGame(root,{levels:[level],checkProof:async(_,body)=>{
    proof=body;
    return {ok:false,incomplete:true,diagnostics:[],goalStates:[{target:'R',context:[...context,'h : P']}]};
  }});
  assert.equal($('[data-original]').href,'https://example.org/game');
  assert.equal($('[data-original]').hidden,false);
  const menu=()=> $('[data-palette] select[data-theorem="exact"]');
  const choose=(select,value)=>{
    select.value=value;
    assert.equal(select.value,value);
    select.dispatchEvent(new w.Event('change',{bubbles:true}));
  };
  assert.ok(!menu().querySelector('option[value=h]'));
  $('[data-palette] [data-proof-op=intro] .palette-piece').click();
  for(let i=0;i<120&&!menu().querySelector('option[value=h]');i++) await delay(10);
  assert.equal(proof,'intro h');
  assert.ok(menu().querySelector('option[value=h]'));
  choose(menu(),'g');
  assert.equal($('.compose-step[open]'),null);
  const drawer=$('[data-proof-op=exact] .compose-step');
  drawer.open=true;
  await delay(10);
  const hole=()=>$('.compose-step[open] .term-hole + select');
  choose(hole(),'g');
  assert.equal(hole().parentElement.querySelector('.term-expected').textContent,'Q');
  choose(hole(),'f');
  assert.equal(hole().parentElement.querySelector('.term-expected').textContent,'P');
  choose(hole(),'h');
  assert.equal($('.compose-step[open] .compose-preview').textContent,'exact g (f h)');
});

async function cascade(t) {
  const {tacticToolbox}=await import('../ui/tactic-toolbox.js');
  const {root,w}=studio(t);
  const context=['P Q R : Prop','hp hp2 : P','hq : Q','f : P → Q','g : Q → R','pair : P → Q → R'];
  const level=tacticToolbox({id:'term',gameId:'test',gameTitle:'Demo',title:'Term',world:'W',
    statement:'R',context,blocks:[],tactics:['exact','apply']});
  const proofs=[];
  mountGame(root,{levels:[level],checkProof:async(_,source)=>{
    proofs.push(source);
    return {ok:true,goalStates:[],diagnostics:[],stepGoals:[[{target:'R',context}],[]]};
  }});
  const $=s=>root.querySelector(s);
  const panels=()=>[...root.querySelectorAll('.term-menu')];
  const pick=name=>panels().at(-1).querySelector('[data-value="'+name+'"]');
  const key=(target,key)=>target.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  const trigger=$('[data-proof-op=exact] .theorem-trigger');
  const code=()=>$('[data-proof-op=exact] .palette-code').textContent;
  return {root,w,$,panels,pick,key,trigger,code,proofs};
}

test('hover follows function types without changing a draft, chips edit placed subterms',async t=>{
  const {w,$,panels,pick,trigger,code,proofs}=await cascade(t);
  trigger.click();
  assert.equal($('dialog'),null);
  assert.equal(pick('g').querySelector('small').textContent,'Q → R');
  pick('g').parentNode.dispatchEvent(new w.MouseEvent('pointerenter'));
  assert.equal(panels().length,1);
  await delay(225);
  assert.equal(panels().length,2);
  assert.match($('.term-back').textContent,/Q$/);
  pick('f').nextElementSibling.click();
  assert.match(panels().at(-1).querySelector('.term-back').textContent,/P$/);
  assert.deepEqual(proofs,[]);
  assert.equal(code(),'exact');
  pick('hp').click();
  assert.equal(code(),'exact g (f hp)');
  assert.equal(panels().length,0);
  assert.equal($('.compose-step[open]'),null);
  assert.equal($('.term-parts').dataset.source,'g (f hp)');
  $('[data-proof-op=exact] .palette-piece').click();
  for(let i=0;i<100&&!proofs.length;i++) await delay(10);
  assert.deepEqual(proofs,['exact g (f hp)']);
  $('.step-row .term-part .term-part .term-part-pick').click();
  pick('hp2').click();
  assert.equal($('.step-row pre').textContent,'exact g (f hp2)');
  $('.step-row .term-part-pick').click();
  pick('hq').click();
  assert.equal($('.step-row pre').textContent,'exact g hq');
});

test('keyboard, touch arrows, multiple arguments, cancellation and stale menus',async t=>{
  const {root,w,$,panels,pick,key,trigger,code,proofs}=await cascade(t);
  key(trigger,'ArrowDown');
  assert.equal(document.activeElement,pick('hp'));
  key(document.activeElement,'ArrowUp');
  assert.ok(document.activeElement.matches('.term-advanced'));
  key(document.activeElement,'Home');
  key(document.activeElement,'ArrowDown');
  assert.equal(document.activeElement,pick('hp2'));
  key(pick('g'),'ArrowRight');
  assert.equal(panels().length,2);
  key(document.activeElement,'ArrowLeft');
  assert.equal(document.activeElement,pick('g'));
  key(document.activeElement,'Escape');
  assert.equal(document.activeElement,trigger);
  trigger.click();
  const touch=new w.Event('pointerenter');
  Object.defineProperty(touch,'pointerType',{value:'touch'});
  pick('pair').parentNode.dispatchEvent(touch);
  await delay(225);
  assert.equal(panels().length,1);
  pick('pair').nextElementSibling.click();
  key(pick('hp'),'Enter');
  assert.equal(code(),'exact');
  assert.match(panels().at(-1).querySelector('.term-back').textContent,/2.*Q/);
  key(pick('hq'),'Enter');
  assert.equal(code(),'exact pair hp hq');
  trigger.click();
  pick('g').click();
  assert.equal(code(),'exact g');
  trigger.click();
  root.click();
  assert.equal(panels().length,0);
  trigger.click();
  const stale=pick('hp');
  $('select[data-theorem=exact] option[value=hp]').remove();
  stale.click();
  assert.equal(panels().length,0);
  assert.equal(code(),'exact g');
  assert.deepEqual(proofs,[]);
});

test('apply keeps Lean syntax and distinct operand selections after keyboard navigation',async t=>{
  const {$,pick,key,code,panels}=await cascade(t);
  const trigger=$('[data-proof-op=apply] .theorem-trigger');
  trigger.click();
  key(pick('g'),'ArrowRight');
  key(pick('f'),'ArrowRight');
  key(pick('hp'),'Enter');
  const apply=()=>$('[data-proof-op=apply] .palette-code').textContent;
  assert.equal(apply(),'apply g (f hp)');
  assert.equal(trigger.textContent,'g');
  assert.equal(code(),'exact');
  $('[data-proof-op=apply] .term-part-pick').click();
  key(pick('hq'),'Escape');
  assert.equal(panels().length,0);
  assert.equal(apply(),'apply g (f hp)');
  $('[data-proof-op=apply] .term-part-pick').click();
  pick('hq').click();
  assert.equal(apply(),'apply g hq');
});

test('a two-input rule can be partially applied without opening the code editor',async t=>{
  const {$,pick,trigger,code,panels}=await cascade(t);
  trigger.click();
  pick('pair').nextElementSibling.click();
  assert.equal($('.term-partial'),null);
  pick('hp').click();
  assert.equal(code(),'exact');
  assert.ok($('.term-partial').textContent.includes('pair hp'));
  $('.term-partial').click();
  assert.equal(panels().length,0);
  assert.equal(code(),'exact pair hp');
});
