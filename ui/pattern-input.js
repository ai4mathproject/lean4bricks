import {msg} from '../i18n/ui.js';
import {builtInStep} from './model.js';
import {bindings,practiceContext} from './rewrite-scope.js';

const name=/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u;

// The source is chosen separately from the names that become available
// after the split. Only parse the patterns this compact editor can express.
export function readPattern(op,arg) {
  if(op==='by_cases') {
    const m=/^(\S+)\s*:\s*(.+)$/u.exec(arg);
    if(m && name.test(m[1])) return {source:m[2],kind:'test',names:[m[1]]};
    return null;
  }
  const match=op==='obtain'?/^(.+?)\s*:=\s*(.+)$/u.exec(arg):/^(.+?)\s+with\s+(.+)$/u.exec(arg);
  if(!match) return null;
  const [,pattern,source]=op==='obtain'?match:[null,match[2],match[1]];
  const tuple=pattern.startsWith('⟨') && pattern.endsWith('⟩');
  const names=(tuple?pattern.slice(1,-1).split(','):pattern.split('|')).map(x=>x.trim());
  if(names.length<2 || !names.every(n=>name.test(n))) return null;
  return {source,kind:tuple?'tuple':'or',names};
}

// Course walkthroughs and palette inputs must agree even after the learner
// has named a different hypothesis with the suggested identifier.
export function freshPatternNames(suggestions,used) {
  const taken=new Set(used.keys());
  return suggestions.map(base=>{
    let next=base;
    const [,stem,digits]=/^(.*?)([0-9]*)$/u.exec(base);
    for(let n=BigInt(digits||0)+1n;taken.has(next);n++)next=stem+n;
    taken.add(next);
    return next;
  });
}

export function patternStep(block,option,fields,used=new Map()) {
  if(!option || !option.source.trim() || /[\r\n;]/u.test(option.source)) return null;
  const names=fields.map(x=>x.trim());
  if(names.length!==option.names.length || new Set(names).size!==names.length ||
     names.some(n=>!name.test(n) || n==='_' || used.has(n))) return null;
  const lhs=option.kind==='tuple'?'⟨'+names.join(', ')+'⟩':names.join(' | ');
  const {source}=option;
  const op=block.code.split(' ')[0];
  const arg=op==='by_cases'?names[0]+' : '+source:op==='obtain'?lhs+' := '+source:source+' with '+lhs;
  return builtInStep(block,arg,true);
}

export function createPatternInput(doc,{block,level,initial,onPreview,onCommit}) {
  const op=block.code.split(' ')[0], split=op==='by_cases';
  const saved=initial && readPattern(op,initial.argument);
  function el(tag,cls,text) {
    const node=doc.createElement(tag);
    if(cls) node.className=cls;
    if(text) node.textContent=text;
    return node;
  }
  const node=el('div','pattern-input');
  const select=el('select','pattern-source');
  const source=el('label','');
  source.append(el('span','',split?msg('命题','Proposition'):msg('条件','Fact')),select);
  const typed=el('input','pattern-test');
  typed.placeholder=msg('输入命题','Enter a proposition');
  typed.setAttribute('aria-label',typed.placeholder);
  typed.hidden=true;
  const names=el('div','pattern-names');
  const status=el('small','pattern-error');
  status.setAttribute('role','status');
  const save=el('button','',msg('应用修改','Apply changes'));
  save.type='button';
  node.append(source,typed,names,status);
  if(initial) node.append(save);
  let last, options=[], fields=[], used=new Map(), next;
  function option() {
    if(split && select.value===':custom') return {source:typed.value.trim(),kind:'test',names:['h']};
    return options.find(o=>o.source===select.value);
  }
  function preview() {
    const choice=option();
    next=patternStep(block,choice,fields.map(x=>x.value),used);
    const bad=choice?.source && !next;
    status.hidden=!bad;
    status.textContent=bad?msg('请使用互不重复的新名字。','Choose distinct fresh names.'):'';
    save.disabled=!next || next.text===initial?.text;
    onPreview?.(next);
  }
  function render(preserve) {
    const choice=option();
    typed.hidden=select.value!==':custom';
    fields=freshPatternNames(choice?.names??[],used).map((suggestion,i)=>{
      const input=el('input','pattern-name');
      input.autocomplete='off';input.spellcheck=false;
      input.setAttribute('aria-label',msg('新名字 {n}','New name {n}',{n:i+1}));
      input.value=preserve?.[i]??suggestion;
      input.addEventListener('input',preview);
      return input;
    });
    names.replaceChildren(el('span','',msg('取名','Names')));
    names.hidden=!fields.length;
    for(const [i,field] of fields.entries()) {
      if(i && choice.kind==='or') names.append(el('span','',msg('或','or')));
      names.append(field);
    }
    preview();
  }
  typed.addEventListener('input',preview);
  select.addEventListener('change',()=>render());
  save.addEventListener('click',()=>{if(!save.disabled) onCommit(next);});
  return {node,update({context,target}) {
    if(!context && last!==undefined) return;
    const key=JSON.stringify([context,target]);
    if(key===last) return;
    const previous=last===undefined?saved?.source:select.value;
    const edited=last===undefined?saved?.names:fields.map(x=>x.value);
    last=key;
    used=bindings(practiceContext(level,context??[]));
    options=block.patterns({facts:used,target,context:context??[]});
    if(saved && !options.some(o=>o.source===saved.source)) options=[...options,saved];
    const available=split || !!options.length;
    const prompt=el('option','',available?msg('请选择…','Choose…'):msg('暂无可拆分的条件','No fact to split'));
    prompt.value='';prompt.disabled=true;
    select.replaceChildren(prompt);
    for(const o of options) {
      const item=el('option','',o.label || o.source);
      item.value=o.source;
      item.title=used.get(o.source) || o.source;
      select.append(item);
    }
    if(split) {
      const custom=el('option','',msg('输入其他命题…','Other proposition…'));
      custom.value=':custom';select.append(custom);
    }
    select.disabled=!available;
    select.value=previous && (options.some(o=>o.source===previous) || previous===':custom')?previous:'';
    render(previous===select.value?edited:null);
  }};
}
