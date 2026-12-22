import assert from 'node:assert/strict';
import test from 'node:test';
import {studyHints} from '../ui/study-hints.js';
import {createHaveEditor} from '../ui/have-editor.js';

test('the library can supply a have fact without injecting a hypothesis',()=>{
  const doc={createElement(){return Object.assign(new EventTarget(),{
    children:[],value:'',append(...xs){this.children.push(...xs);},
    replaceChildren(...xs){this.children=xs;},setAttribute(){},style:{setProperty(){}},
  });}};
  const level={simpleByDefault:true,priorTheorems:[{name:'lemmaP',declaration:'lemmaP : ¬P'}]};
  const block={argumentKind:'have',id:'have',args:[],code:'have {arg}',bookFacts:['lemmaP']};
  let result;
  const field=createHaveEditor(doc,{block,level,onPreview:step=>{result=step;}});
  const context=['P : Prop','hp : P'];
  field.update(context,{simple:true,ready:true});
  const get=(node,cls)=>node.className===cls?node:node.children?.map(n=>get(n,cls)).find(Boolean);
  const name=get(field.node,'have-name'), basis=get(field.node,'have-source');
  assert.deepEqual(basis.children.map(o=>o.value),['','hp','lemmaP']);
  assert.equal(result,null);
  name.value='negative'; name.dispatchEvent(new Event('input'));
  basis.value='lemmaP'; basis.dispatchEvent(new Event('change'));
  assert.equal(result.text,'have negative := lemmaP');
  assert.deepEqual(context,['P : Prop','hp : P']);
  field.destroy();
});

test('practice help orders the reasoning, controls, example and alternative',()=>{
  const level={guidedPractice:true,stepHelp:()=>({reason:'why',details:['where'],example:'exact h',alternatives:['alternative']})};
  const state={target:'P',context:['h : P']};
  const result={goalStates:[state,state]};
  assert.deepEqual(studyHints(level,'x',result,0,'en').map(h=>h.text),['why','where','exact h','alternative']);
  assert.equal(studyHints(level,'x',result,1,'en').length,2);
});

test('interactive guidance replaces generated example snippets without deleting custom instructions',()=>{
  const base={kind:'text',text:'Choose an arbitrary integer',trigger:'help'};
  const old={kind:'example',text:'intro n',trigger:'help'};
  const level={guidedPractice:true,statement:'∀ n, P n',context:[],defaultHints:[base],
    stepHelp:()=>({reason:base.text,example:'intro n',operation:{op:'intro',steps:['Choose n and click Introduce.']}}),
    isLegacyHint:hint=>hint.text===old.text || hint.text===base.text};
  for (const hints of [level.defaultHints,[old],[base,old]]) {
    const result=studyHints({...level,hints},'',null,0,'en');
    assert.equal(result.length,1);
    assert.equal(result[0].kind,'text');
    assert.equal(result[0].operation.op,'intro');
  }
  const custom={...base,text:'Teacher note'};
  assert.deepEqual(studyHints({...level,hints:[custom,old]},'',null,0,'en'),[custom]);
});
