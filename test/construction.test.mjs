import test from 'node:test';
import assert from 'node:assert/strict';
import {observationFile} from '../ui/lean-observation.js';
import {theoremBinders} from '../ui/theorem-binders.js';
import {brickLabel} from '../ui/tactic-labels.js';
import {anonymousCount,localTerms} from '../ui/tactic-toolbox.js';
import {pairTypes,resolveChoice,substituteLocals} from '../ui/scoped-terms.js';
import {typeEnvironment} from '../ui/term-types.js';
import {readTerm,termText} from '../ui/term-bricks.js';

test('data construction previews are anonymous and keep dependent binders',()=>{
  const theoremHeader='noncomputable def brickChallenge {A : Type} (x : A) : A := by';
  assert.deepEqual(theoremBinders(theoremHeader),['A : Type','x : A']);
  const doc=observationFile({theoremHeader,prelude:''});
  doc.example('', ['exact x']);
  doc.example('', ['assumption']);
  assert.equal(doc.source().match(/^example /gm).length,2);
  assert.ok(!doc.source().includes('brickChallenge'));
  assert.equal(brickLabel({code:'exact {arg}'},true),brickLabel({code:'exact {arg}'})+' · exact');
});

test('a projection leaves the menu when its local binder leaves scope',()=>{
  const block={scopedChoices:[{value:'p.1',requires:['p']}]};
  assert.deepEqual([...localTerms({},['A B : Type','p : A × B'],block).keys()],['p','p.1']);
  assert.deepEqual([...localTerms({},['A B : Type'],block).keys()],[]);
  assert.deepEqual([...localTerms({},['p : A × B'],{...block,expressionsOnly:true}).keys()],['p.1']);
});

test('renaming, nested dependencies, binder shadowing and repeated domains',()=>{
  const renamed=new Map([['A','Type'],['u','A'],['v','A'],['e','u = v']]);
  const equality={value:'[eq x, eq y, p]',requires:['A'],
    parameters:[['x','A',0,2],['y','A',1,2],['p','x = y'],['eq','∀ (x : A), f x = g x']]};
  assert.equal(resolveChoice(equality,renamed),null);
  renamed.set('aux','∀ (x : A), f x = g x');
  assert.equal(resolveChoice(equality,renamed),'[aux u, aux v, e]');
  renamed.set('e','v = u');
  assert.equal(resolveChoice(equality,renamed),null);
  const fn={value:'fun a ↦ f (Sum.inl a)',requires:[],parameters:[['f','A ⊕ B → C']],binders:['a']};
  assert.equal(resolveChoice(fn,new Map([['a','A ⊕ B → C']])),'fun a1 ↦ a (Sum.inl a1)');
  assert.equal(substituteLocals("f x (x₁ x' y.x)",new Map([['x','z']])),"f z (x₁ x' y.x)");
});
test('products and conjunctions expose independent typed projections only in their own scope',()=>{
  const context=['X Y Z : Type','p : X × Y','h : P ∧ Q','f : (X → Z) × (Y → Z)'];
  const block={code:'exact {arg}'},level={projectPairs:true};
  const terms=localTerms(level,context,block);
  assert.equal(terms.get('p.1'),'X');
  assert.equal(terms.get('h.2'),'Q');
  assert.equal(terms.get('f.2'),'Y → Z');
  assert.equal(typeEnvironment(level,context).get('f.1'),'X → Z');
  assert.equal(termText(readTerm('f.2 p.2')),'f.2 p.2');
  assert.equal(pairTypes('P → Q ∧ R','h'),undefined);
  assert.equal(pairTypes('P ∧ R ∨ Q ∧ R','h'),undefined);
  assert.equal(pairTypes('∀ (x : A), P x ∧ Q x','h'),undefined);
  assert.deepEqual(pairTypes('(a : A) × B a','d'),['A','B d.1']);
  assert.ok(!localTerms(level,context.slice(0,1),block).has('p.1'));
});

test('the Lean label is the actual command, and Iff and Equiv projections have both directions',()=>{
  for(const op of ['exact','refine','rcases','use','cases','rw','rename_i','intro']) {
    assert.equal(brickLabel({code:op+' {arg}'},'lean'),op);
  }
  const types=typeEnvironment({projectPairs:true},['h : P ↔ Q','e : A ≃ B']);
  assert.equal(types.get('h.mp'),'P → Q');
  assert.equal(types.get('h.mpr'),'Q → P');
  assert.equal(types.get('e.toFun'),'A → B');
  assert.equal(types.get('e.invFun'),'B → A');
  assert.equal(pairTypes('A × B ⊕ C × D','p'),undefined);
});

test('anonymous local names can be replaced without colliding with existing names',()=>{
  const context=['P Q : Prop','u : Q','h✝ : P','k✝ : P'];
  assert.equal(anonymousCount(context),2);
  const fresh=localTerms({},context,{expressionsOnly:true,whenAnonymous:true});
  assert.deepEqual([...fresh.keys()],['v u2']);
  assert.equal(anonymousCount(['u : P','v : Q']),0);
});

test('raw Lean mode presents actual tactics for all supported templates',()=>{
  for(const op of ['exact','apply','have','let','rename_i','induction','funext','use','constructor']){
    assert.equal(brickLabel({code:op+' {arg}',label:'label'},'lean'),op);
  }
});
