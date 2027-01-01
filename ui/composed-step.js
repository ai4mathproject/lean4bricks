import {tacticLabel} from './tactic-labels.js';
import {applyStep,splitApplication} from './apply-location.js';
// Adapters for term-consuming proof steps. The existing quick editors stay
// available. No Lean request is made until the expression drawer is opened.
import {msg} from '../i18n/ui.js';
import {words} from './lean-words.js';
import {builtInStep,rewriteStep} from './model.js';
import {readTerm,termText,application,ref,asArgument} from './term-bricks.js';
import {createTermComposer} from './term-composer.js';
import {rewriteRules} from './rewrite-direction.js';
import {hypothesisLocations} from './rewrite-scope.js';

export function compositionMode(block) {
  if (!block) return null;
  if (block.code==='use {arg}' || block.code==='apply Exists.intro {arg}') return 'witness';
  if (block.code==='rw {arg}' || block.code==='rw [{arg}]') return 'rw';
  if (/^(exact|apply) (?:[\w.]+ )?\{arg\}$/u.test(block.code) && block.argumentKind!=='witness')
    return block.code.split(' ')[0];
  return null;
}

export function composeStep(block,parts,location='⊢') {
  const mode=compositionMode(block);
  if(!mode || !parts.length || parts.some(p=>!p.text)) return null;
  if(mode==='rw'){
    const rules=parts.map(p=>(p.reverse?'← ':'')+p.text);
    const code='rw ['+rules.join(', ')+']'+(location==='⊢'?'':' at '+location);
    return rewriteStep(block,code);
  }
  const term=parts[0].text;
  if (mode==='apply' && block.applyAt) return applyStep(block,term,location);
  if (mode==='witness') return builtInStep(block,asArgument(term),true);
  const fixed=block.code.split(' ')[1];
  if (fixed!=='{arg}' && !term.startsWith(fixed+' ')) return null;
  return builtInStep(block,fixed==='{arg}' ? term : term.slice(fixed.length+1),true);
}

export function createComposedStep(doc,{level,block,initial,onCommit,probe,schema}) {
  const mode=compositionMode(block);
  const el=(tag,cls,text)=>{
    const node=doc.createElement(tag);
    node.className=cls;
    if (text) node.textContent=text;
    return node;
  };
  const btn=(label,action)=>{
    const button=el('button','',label);
    button.type='button';
    button.addEventListener('click',action);
    return button;
  };
  const node=el('details','compose-step');
  const summary=el('summary','',msg('组合积木','Compose blocks'));
  const stack=el('div','compose-stack');
  const preview=el('code','compose-preview');
  const controls=el('div','compose-actions');
  const location=el('select','rewrite-location');
  const scopedApply=mode==='apply' && block.applyAt;
  const original=scopedApply && initial ? splitApplication(initial.argument) : null;
  location.setAttribute('aria-label',scopedApply?msg('应用对象','Apply to'):msg('改写对象','Rewrite at'));
  const rules=initial && mode==='rw' ? rewriteRules(initial.text) : null;
  let destination=original?.location || rules?.location || '⊢', fields=[],next,settings,prepared=false,lastKey;
  const submit=btn(initial?msg('应用修改','Apply changes'):msg('加入证明','Add to proof'),()=>{
    if (!next || submit.disabled) return;
    onCommit(next);
    if(!initial) {
      clear();
      node.open=false;
    }
  });
  function paint(){
    next=composeStep(block,fields,destination);
    preview.textContent=next?.text || '';
    preview.hidden=!next;
    submit.disabled=!settings?.ready || !next || next.text===initial?.text;
  }
  function clear(){
    for(const field of fields) field.composer.destroy();
    fields=[];
    stack.replaceChildren();
    prepared=false;
    lastKey=null;
    destination=original?.location || rules?.location || '⊢';
  }
  function add(term=null,reverse=false) {
    const row=el('div','compose-rule');
    const field={text:termText(term),reverse};
    fields.push(field);
    const composer=createTermComposer(doc,{
      initial:term,level,mode,probe,schema,pairInput:mode==='witness' && !!block.pairInput,
      command:text=>{
        const upto=fields.slice(0,fields.indexOf(field)+1);
        return composeStep(block,upto.map(f=>f===field?{...f,text}:f),destination)?.text;
      },
      onEdit:text=>{
        const changed=field.text!==text;
        field.text=text;
        paint();
        if (changed && mode==='rw') {
          for (const later of fields.slice(fields.indexOf(field)+1)) later.composer.refresh();
        }
      },
    });
    field.composer=composer;
    if(mode==='rw'){
      const bar=el('div','compose-actions');
      const direction=btn('',()=>{
        field.reverse=!field.reverse;
        updateDirection();
        for (const f of fields.slice(fields.indexOf(field))) f.composer.refresh();
      });
      function updateDirection(){
        direction.textContent=field.reverse ? msg('← 反向','← Reverse') : msg('→ 正向','→ Forward');
        direction.setAttribute('aria-pressed',String(field.reverse));
      }
      updateDirection();
      bar.append(direction,btn(msg('移除','Remove'),()=>{
        if (fields.length===1) {composer.setTerm(null);return;}
        fields=fields.filter(f=>f!==field);
        composer.destroy();row.remove();paint();
        for (const f of fields) f.composer.refresh();
      }));
      row.append(bar);
    }
    row.append(composer.node);
    stack.append(row);
    composer.update(settings.context,settings);
    return composer;
  }
  if(mode==='rw'){
    controls.append(btn(msg('+ 等式','+ Rule'),()=>add()));
  }
  if(block.code==='rw {arg}' || scopedApply){
      const label=el('label','rewrite-destination',msg('作用于','At'));
      label.append(location);
      controls.append(label);
      location.addEventListener('change',()=>{
        destination=location.value;
        for(const f of fields) f.composer.refresh();
        paint();
      });
  }
  function refresh(){
    if (!settings?.ready || !node.open) return;
    if (!prepared) {
      prepared=true;
      if (rules?.rules.length) {
        for(const rule of rules.rules) add(readTerm(rule.term),rule.reverse);
      } else if (mode==='exact' && block.code!=='exact {arg}') {
        const head=block.code.split(' ')[1];
        const sample=block.args?.[0];
        const count=words(sample?.value ?? sample ?? '').length || 1;
        add(initial ? readTerm(head+' '+initial.argument) : application(ref(head),Array(count).fill(null)));
      } else add(initial && mode!=='rw'?readTerm(original?.term ?? initial.argument):null);
    } else for(const f of fields) f.composer.update(settings.context,settings);
    if(block.code==='rw {arg}' || scopedApply){
      const names=hypothesisLocations(settings.context,level);
      if (initial && destination!=='⊢') names.set(destination,names.get(destination)||'');
      if (destination!=='⊢' && !names.has(destination)) destination='⊢';
      location.replaceChildren(...['⊢',...names.keys()].map(key=>{
        const opt=el('option','',key==='⊢'?msg('目标','Goal'):key);
        opt.value=key;opt.title=names.get(key)||opt.textContent;return opt;
      }));
      location.value=destination;
    }
    paint();
  }
  if (mode==='apply' && !level.initialGoals && !level.blocks?.some(b=>b.code==='use {arg}')) {
    // Start an existential introduction from a blank witness, never a solution.
    const supply=btn(tacticLabel('use'),()=>{
      fields[0].composer.setTerm(application(ref('Exists.intro'),[null,null]));
    });
    supply.className='compose-exists';
    controls.append(supply);
  }
  node.append(summary,stack,controls,preview,submit);
  node.addEventListener('toggle',()=>{
    if(node.open)refresh();
    else for(const field of fields)field.composer.pause();
  });
  function startApplication(name,count) {
    // A fresh selection may open a new drawer but never overwrite an existing tree.
    if (!settings?.ready || prepared || initial || !count) return;
    node.open=true;
    refresh();
    fields[0].composer.setTerm(application(ref(name),Array(count).fill(null)));
  }
  return {node,destroy:clear,startApplication,update(state){
    if(state.simple && node.open) node.open=false;
    if(!state.context || state.ready===false) {
      if(settings?.ready) for(const f of fields) f.composer.pause();
      settings={...settings,ready:false};
      submit.disabled=true;
      lastKey=null;
      return;
    }
    const key=JSON.stringify([state.prefix,state.target,state.context]);
    if (lastKey===key) return;
    if(!initial && settings?.prefix!==undefined && settings.prefix!==state.prefix && prepared) {
      clear();
      node.open=false;
    }
    settings=state;
    lastKey=key;
    const supply=controls.querySelector('.compose-exists');
    if (supply) supply.hidden=!state.target?.trim().startsWith('∃');
    refresh();
  }};
}
