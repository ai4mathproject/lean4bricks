import {msg} from '../i18n/ui.js';
import {builtInStep} from './model.js';
import {bindings,hypothesisLocations} from './rewrite-scope.js';
import {slotParams,parameterTypes,typeEnvironment} from './term-types.js';
import {readTerm,value,application,ref,termText} from './term-bricks.js';
import {createTermComposer} from './term-composer.js';

const identifier=/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u;
const manual=':term';

// A typed or compound proof keeps its complete declaration, even if it cannot
// be expressed as an application of one named hypothesis.
export function parseHave(argument) {
  const split=argument.indexOf(':=');
  if (split<0) return null;
  const head=argument.slice(0,split).trim();
  const name=head.split(/[\s:]/u,1)[0];
  const term=argument.slice(split+2).trim();
  if (!identifier.test(name) || !term) return null;
  const annotation=head.slice(name.length);
  const fn=term.split(/\s/u,1)[0];
  if (annotation || !identifier.test(fn) || ['fun','by','let','if','match'].includes(fn)) {
    return {name,source:manual,argument:argument.slice(name.length).trim()};
  }
  return {name,source:fn,argument:term.slice(fn.length).trim()};
}

export function haveStep(block, name, source, value) {
  name=name.trim();
  value=value.trim();
  if (!identifier.test(name) || name==='_' || !source || /[\r\n]/u.test(value)) return null;
  let declaration;
  if (source===manual) {
    if (!value) return null;
    declaration=name+(value.startsWith(':')?' ':' := ')+value;
  } else {
    if (!identifier.test(source)) return null;
    // Accept pairs of coordinates with or without parentheses.
    if (block.pairInput && /^-?\d+\s*[,，]\s*\d+$/u.test(value)) value='('+value.replace('，',',')+')';
    declaration=name+' := '+source+(value?' '+value:'');
  }
  return builtInStep(block,declaration,!block.args.includes(declaration));
}

export function createHaveEditor(doc,{block,initial,onPreview,onCommit,level,probe,schema}) {
  const palette=!initial;
  const saved=initial && parseHave(initial.argument);
  const node=doc.createElement('div');
  node.className='have-fields';
  const label=doc.createElement('label');
  const caption=doc.createElement('span');
  caption.textContent=msg('取名','Name');
  const name=doc.createElement('input');
  name.className='have-name';
  name.autocomplete='off';
  name.spellcheck=false;
  name.value=saved?.name || '';
  label.append(caption,name);
  const message=doc.createElement('small');
  message.setAttribute('role','status');
  const submit=doc.createElement('button');
  submit.type='button';
  submit.textContent=msg('应用修改','Apply changes');
  let contextKey, locals=new Map(), next, term;
  function paint() {
    const input=name.value.trim();
    const duplicate=locals.has(input);
    const valid=identifier.test(input) && input!=='_';
    message.textContent=duplicate ? msg('这个名字已经用过了。','That name is in use.')
      : input && !valid ? msg('请填写一个有效的名称。','Enter a valid name.') : '';
    message.hidden=!message.textContent;
    next=valid && !duplicate && term ? haveStep(block,input,manual,term) : null;
    submit.disabled=!next || next.text===initial?.text;
    onPreview?.(next);
  }
  function asTerm(arg) {
    const parsed=parseHave(arg);
    if (!parsed) return null;
    if (parsed.source===manual && !parsed.argument.startsWith(':=')) return value(parsed.argument);
    return readTerm(arg.slice(arg.indexOf(':=')+2));
  }
  let tree=saved ? asTerm(initial.argument) : null;
  const quickMode=block.pairInput || level?.simpleByDefault;
  let compact=quickMode && (!tree || tree.kind==='ref' ||
    (tree.kind==='app' && tree.fn.kind==='ref' && tree.args.every(a=>a.kind!=='app')));
  let latest=[], settings={};
  const composition=createTermComposer(doc,{
    initial:tree,pairInput:block.pairInput,level,probe,schema,
    onEdit:(source,current)=>{
      if(!compact){
        term=source;tree=current;
        toggle.disabled=!canSimplify();
        paint();
      }
    },
  });
  node.append(label);
  const quick=doc.createElement('div');
  quick.className='have-quick';
  const basis=doc.createElement('select');
  basis.className='have-source';
  basis.setAttribute('aria-label',msg('选择依据','Choose a fact'));
  const args=doc.createElement('div');
  args.className='quick-args';
  const toggle=doc.createElement('button');
  toggle.type='button';
  toggle.className='term-switch';
  function line(text,control) {
    const row=doc.createElement('label');
    const heading=doc.createElement('span');
    heading.textContent=text;
    row.append(heading,control);
    return row;
  }
  quick.append(line(msg('依据','Fact'),basis),args);
  function showQuick() {
    const facts=hypothesisLocations(latest,{propositionHeads:level?.propositionHeads});
    // A course may also offer proved book results. They are sources for
    // have, not local assumptions until the student binds one.
    for (const key of block.bookFacts ?? []) {
      if (locals.has(key)) continue;
      const type=typeEnvironment(level,latest).get(key);
      if (type) facts.set(key,type);
    }
    const selected=tree?.fn?.name || tree?.name || '';
    if (selected && !facts.has(selected) && (!palette || locals.has(selected))) facts.set(selected,locals.get(selected)||'');
    basis.replaceChildren(...['',...facts.keys()].map(key=>{
      const option=doc.createElement('option');
      option.value=key;
      const description=level?.courseLocale==='zh' && block.bookFacts?.includes(key) && level.ruleLabels?.[key];
      option.textContent=description ? key+' · '+description : key||msg('选择依据','Choose a fact');
      option.title=facts.get(key)||'';
      return option;
    }));
    if (selected && !facts.has(selected)) tree=null;
    basis.value=tree?selected:'';
    const slots=slotParams(basis.value,facts.get(basis.value));
    args.replaceChildren();
    if (tree?.kind==='app') {
      const fields=tree.args.map((arg,i)=>{
        const field=doc.createElement('input');
        field.className='have-argument';
        field.spellcheck=false;
        field.autocomplete='off';
        field.value=termText(arg) || '';
        const caption=tree.args.length===1?msg('代入','Input'):msg('参数 {i}','Arg {i}',{i:i+1});
        args.append(line(caption,field));
        field.addEventListener('input',()=>{
          tree.args[i]=field.value.trim()?value(field.value):null;
          setTypes();
          term=termText(tree);
          paint();
        });
        return field;
      });
      function setTypes(){
        const types=parameterTypes(slots,tree.args);
        fields.forEach((field,i)=>{
          const type=types[i]?.type || '';
          field.placeholder=block.pairInput && type==='R'?msg('数对 (a,b)','Pair (a,b)'):type;
          field.title=type;
        });
      }
      setTypes();
    }
    term=termText(tree);
    paint();
  }
  basis.addEventListener('change',()=>{
    const key=basis.value;
    const count=slotParams(key,locals.get(key) ?? typeEnvironment(level,latest).get(key)).length;
    tree=!key ? null : count ? application(ref(key),Array(count).fill(null)) : ref(key);
    showQuick();
  });
  function canSimplify() {
    return !tree || tree.kind==='ref' || (tree.kind==='app' && tree.fn?.kind==='ref' &&
      tree.args.every(a=>!a || a.kind!=='app'));
  }
  function refresh() {
    quick.hidden=!compact;
    composition.node.hidden=compact;
    toggle.textContent=compact?msg('组合积木','Compose blocks'):msg('简版','Simple');
    toggle.setAttribute('aria-expanded',String(!compact));
    toggle.disabled=!compact && !canSimplify();
    if (compact) showQuick();
    else composition.update(latest,settings);
  }
  toggle.addEventListener('click',()=>{
    compact=!compact;
    if(!compact) composition.setTerm(tree);
    refresh();
  });
  if(quickMode) node.append(quick,toggle);
  node.append(composition.node);
  // Later lessons can start from an editable compound proof or annotation.
  if (!quickMode && block.args.length) {
    const templates=doc.createElement('select');
    templates.className='have-templates';
    templates.setAttribute('aria-label',msg('载入表达式','Load expression'));
    for (const [i,arg] of ['',...block.args].entries()) {
      const opt=doc.createElement('option');
      opt.textContent=i ? arg.slice(parseHave(arg).name.length).trim().replace(/^:=\s*/u,'')
        : msg('载入表达式…','Load expression…');
      templates.append(opt);
    }
    templates.addEventListener('change',()=>{
      if (templates.selectedIndex) composition.setTerm(asTerm(block.args[templates.selectedIndex-1]));
      templates.selectedIndex=0;
    });
    node.append(templates);
  }
  node.append(message);
  if (!palette) node.append(submit);
  function update(context,options={}) {
    if (!context && contextKey!==undefined) return;
    const key=JSON.stringify([context,options.prefix,options.target,options.simple]);
    if (key===contextKey) return;
    contextKey=key;
    latest=context ?? [];
    settings=options;
    if (quickMode && typeof options.simple==='boolean') {
      toggle.hidden=true;
      const nextMode=options.simple && canSimplify();
      if (compact && !nextMode) composition.setTerm(tree);
      if (!compact && nextMode) composition.pause();
      compact=nextMode;
    }
    const updated=bindings(latest);
    const entered=name.value.trim();
    if (palette && updated.has(entered) && !locals.has(entered)) {
      name.value='';
      tree=null;
      composition.setTerm(null);
    }
    locals=updated;
    refresh();
  }
  name.addEventListener('input',paint);
  function commit() { if (!submit.disabled) onCommit?.(next); }
  submit.addEventListener('click',commit);
  node.addEventListener('keydown',event=>{
    if (!palette && event.key==='Enter' && !event.isComposing && event.target.tagName==='INPUT') {
      event.preventDefault();
      commit();
    }
  });
  return {node,update,destroy:composition.destroy};
}
