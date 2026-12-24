import {msg} from '../i18n/ui.js';
import {groupEnd} from './lean-words.js';

// Lean sometimes omits an inferable binder type. A course can declare the
// missing type (or resolve an alias) without supplying any UI wording.
export function witnessBinder(target='') {
  const body=/^∃\s+(.+)$/su.exec((target??'').trim())?.[1];
  if(!body) return {};
  const first=body.startsWith('(')?body.slice(1,groupEnd(body,0)-1):body.split(',',1)[0];
  const colon=first.indexOf(':');
  const name=(colon<0?first:first.slice(0,colon)).trim().split(/\s+/u)[0];
  return {name:name==='_'?'':name, type:colon<0?'':first.slice(colon+1).trim()};
}

const types={
  Nat:['自然数','Natural number'], Int:['整数','Integer'], Rat:['有理数','Rational number'],
  Real:['实数','Real number'], Complex:['复数','Complex number'],
  Prod:['数对','Pair'], FieldElement:['域元素','Field element'], Polynomial:['多项式','Polynomial'],
  Triple:['三元组','Triple'],
  RingElement:['环元素','Ring element'], ModuleElement:['模元素','Module element'],
  Element:['元素','Element'],
};
const aliases={'ℕ':'Nat','ℤ':'Int','ℚ':'Rat','ℝ':'Real','ℂ':'Complex'};
function typeKey(type) {
  if(typeof type!=='string') return null;
  if(Object.hasOwn(aliases,type)) return aliases[type];
  if(Object.hasOwn(types,type)) return type;
  if(!type.includes('→') && (/^Prod\s/u.test(type)||type.includes('×'))) return 'Prod';
  if(/^Polynomial\s/u.test(type)) return 'Polynomial';
  return null;
}

// A pair is one witness. Two consecutive integer witnesses share one field
// only when the course explicitly enables that input format.
export function witnessCaption(type,name='',translate=msg) {
  if(Array.isArray(type) && type.length===2 && type.every(t=>typeKey(t)==='Int'))
    return translate('两个整数','Two integers');
  const key=typeKey(Array.isArray(type)?type[0]:type) || 'Element';
  return [translate(...types[key]),name].filter(Boolean).join(' ');
}

export function witnessField(target,block={},translate=msg) {
  const binder=witnessBinder(target);
  const supplied=typeof block.witnessType==='function'?
    block.witnessType({target:target??'',...binder}):block.witnessType;
  const type=Array.isArray(supplied)?supplied:typeKey(binder.type) || supplied || binder.type;
  return {name:binder.name,type,caption:witnessCaption(type,binder.name,translate)};
}

// Lean may leave the binder type out of its pretty-printed goal. Reuse the
// term editor's type probe only in that case. An older response must not
// relabel the next witness when a student adds or undoes a step.
export function trackWitnessType(level,block,getState,probe,display) {
  let key,request;
  function cancel() {
    request?.abort();
    request=null;
  }
  function refresh() {
    const {target,prefix,ready}=getState();
    const next=JSON.stringify([target,prefix,ready]);
    if(next===key) return;
    key=next;
    cancel();
    const {name,type,caption}=witnessField(target,block);
    display(caption);
    if(!ready || !probe || type || !/^∃\s/u.test(target??'')) return;
    request=new AbortController();
    const {signal}=request;
    const query={text:'?brickSlot0',mode:'witness',partial:true};
    Promise.resolve(probe(level,prefix,query,signal)).then(info=>{
      if(signal.aborted) return;
      const expected=info?.outer?.get('root') || info?.expected?.get('brickSlot0');
      if(expected) display(witnessCaption(expected,name));
    }).catch(error=>{
      if(!signal.aborted) console.warn('Could not infer the witness type',error);
    });
  }
  return {refresh,destroy:cancel};
}
