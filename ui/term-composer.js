import {msg} from '../i18n/ui.js';
import {hypothesisLocations} from './rewrite-scope.js';
import {typeEnvironment,slotParams,parameterTypes,inspectable,submittedTerm} from './term-types.js';
import {application,ref,value,termText} from './term-bricks.js';

// Expression drags use their own channel. A nested block must never be
// mistaken for a drag of the entire proof row.
const mime='application/x-lean4-term';
const drags=new WeakMap();

export function createTermComposer(doc,{initial,pairInput,onEdit,level,mode='have',probe,schema,command}) {
  const el=(tag,cls,text)=>{
    const n=doc.createElement(tag);
    if(cls) n.className=cls;
    if(text) n.textContent=text;
    return n;
  };
  const button=(text,action,description=text)=>{
    const n=el('button','',text);
    n.type='button';
    n.title=description;
    n.setAttribute('aria-label',description);
    n.addEventListener('click',action);
    return n;
  };
  const node=el('div','term-composer');
  const tray=el('div','term-tray');
  const surface=el('div','term-surface');
  const root={term:initial};
  const slots=[];
  let active, names=new Map(), all=new Map();
  const get=slot=>slot.owner[slot.key];
  const set=(slot,term)=>{slot.owner[slot.key]=term;};
  const status=el('div','term-status');
  status.setAttribute('role','status');
  const params=new Map();
  const questions=new Map();
  let prefix='',target='',generation=0, timer, controller, ready=true, destroyed=false;
  function typesFor(part) {
    const name=part.fn?.name;
    return parameterTypes(params.get(name) || [],part.args);
  }
  function displayType(type) {
    return type?.replace(/\?brickSlot(\d+)/gu,(_,n)=>'□'+(Number(n)+1)).replace(/\?m\.\d+/gu,'_') || '';
  }
  function notify() {
    if (destroyed) return;
    const source=submittedTerm(root.term,mode);
    onEdit(source,root.term);
    const token=++generation;
    clearTimeout(timer);
    controller?.abort();
    status.textContent='';
    status.title='';
    for(const slot of slots) {
      if (!slot.caption) continue;
      const p=slot.parent && typesFor(slot.parent)[slot.key];
      slot.caption.textContent=slot.path==='root' && mode==='exact' ? target :
        p?.type && p.type!=='?' ? displayType(p.type) : '';
      slot.node.classList.remove('term-mismatch');
    }
    const plan=inspectable(root.term);
    if (!probe || !ready || !level || !plan.text || (!root.term && mode!=='witness')) return;
    const head=root.term?.name || root.term?.fn?.name;
    const partial=plan.holes.size>0;
    const arity=root.term?.args?.length ?? 0;
    if (mode==='have' && !partial && plan.text.startsWith(':')) return;
    controller=new AbortController();
    const {signal}=controller;
    timer=setTimeout(async()=>{
      if(token!==generation || destroyed)return;
      try {
        const action=command?.(plan.text);
        const result=await probe(level,prefix,{text:plan.text,head,mode,partial,arity,command:action},signal);
        if(token!==generation || !result || destroyed)return;
        for (const [path,expected] of result.outer ?? []) {
          const slot=slots.find(s=>s.path===path);
          if (!slot?.caption) continue;
          const text=expected.replace(/\?brickParam(\d+)/gu,(_,i)=>termText(root.term?.args?.[i]) || '□'+(Number(i)+1));
          slot.caption.textContent=displayType(text);
        }
        for (const [key,path] of plan.holes) {
          const slot=slots.find(s=>s.path===path);
          const type=displayType(result.expected.get(key));
          if (type && slot?.caption) slot.caption.textContent=type;
        }
        if (result.mismatch) {
          const {term,expected,actual}=result.mismatch;
          const slot=slots.find(s=>s.caption && termText(get(s))===term);
          if(slot) {
            slot.node.classList.add('term-mismatch');
            slot.caption.textContent=displayType(expected);
          }
          status.textContent=msg('这里需要 {expected}，给出的是 {actual}。','Expected {expected}, received {actual}.',
            {expected:displayType(expected),actual:displayType(actual)});
        } else if (!result.ok && !partial) {
          status.textContent=msg('这一步与当前目标或参数类型不符。','Check this expression against the goal and argument types.');
          status.title=result.error;
        } else if (partial && mode==='apply' && source) {
          status.textContent=msg('末尾未填的前提会留作子目标。','Trailing premises can become subgoals.');
        }
      } catch {
        if (!signal.aborted && token===generation) status.textContent=msg('暂时无法预检，提交时由 Lean 核对。','Preview unavailable. Lean will check the submitted step.');
      }
    },220);
  }
  // Expand only a new selection. Loading a saved partial application must not
  // invent more arguments, and switching a rule must not discard filled slots.
  function expand(slot,part,parameters) {
    if (get(slot)!==part) return;
    const parent=slot.key==='fn' ? slot.owner : null;
    if (parent) {
      const last=parent.args.findLastIndex(a=>a!==null);
      parent.args.length=Math.max(parameters.length,last+1);
      parent.args=Array.from(parent.args,x=>x??null);
      if (!parent.args.length) {
        const wrapper=slots.find(s=>get(s)===parent);
        if(wrapper) set(wrapper,part);
      }
    } else if(parameters.length) {
      const expected=slot.parent && typesFor(slot.parent)[slot.key]?.type;
      if (expected && (expected.replace(/\s/g,'')===all.get(part.name)?.replace(/\s/g,'') ||
          /^(?:\(\s*)?∀|→/u.test(expected))) return;
      set(slot,application(part,parameters.map(()=>null)));
    }
  }
  function selectReference(slot,part) {
    const name=part.name;
    if(!name) { notify(); return; }
    const known=params.get(name) || [];
    expand(slot,part,known);
    redraw();
    if (schema && level && ready && (!all.get(name) || known.some(p=>p.type==='?') || name.includes('.'))) {
      const at=prefix;
      const pending=new AbortController();
      questions.get(part)?.abort();
      questions.set(part,pending);
      schema(level,at,'apply '+name,{schemaOnly:true,signal:pending.signal}).then(result=>{
        if (destroyed || pending.signal.aborted || prefix!==at || part.name!==name || !result?.schema?.parsed) return;
        const actual=result.schema.parameters.filter(p=>!p.implicit);
        params.set(name,actual);
        const current=slots.find(s=>get(s)===part);
        if(!current)return;
        if (known.length!==actual.length) {
          expand(current,part,actual);
          redraw();
        } else notify();
      }).catch(()=>{
        if (!pending.signal.aborted && !destroyed && prefix===at && part.name===name && !known.length) {
          status.textContent=msg('无法读取参数类型，可以手动添加参数。','Could not read the signature. Add arguments manually.');
        }
      }).finally(()=>{if(questions.get(part)===pending)questions.delete(part);});
    }
  }
  function choose(slot) {
    active?.node.classList.remove('term-selected');
    active=slot;
    slot.node.classList.add('term-selected');
  }
  function insert(slot,part) {
    if (!slot) return;
    const prev=get(slot);
    if (part.kind==='app' && !part.fn && prev && termText(prev)) part.fn=prev;
    set(slot,part);
    redraw(part);
  }
  function draggable(handle,getPart,source) {
    handle.draggable=true;
    handle.addEventListener('dragstart',event=>{
      event.stopPropagation();
      const part=getPart();
      drags.set(doc,{part,source,root});
      event.dataTransfer.setData(mime,part.kind);
      event.dataTransfer.effectAllowed='copyMove';
    });
    handle.addEventListener('dragend',event=>{
      event.stopPropagation();
      drags.delete(doc);
      for(const slot of slots) slot.node.classList.remove('term-over');
    });
  }
  function dropTarget(slot) {
    const host=slot.node;
    function accept(event) {
      const drag=drags.get(doc);
      if(!drag || !Array.from(event.dataTransfer.types).includes(mime)) return null;
      event.stopPropagation();
      if(drag.source && (drag.source.node.contains(host) || host.contains(drag.source.node))) return null;
      event.preventDefault();
      return drag;
    }
    host.addEventListener('dragover',event=>{
      const drag=accept(event);
      if (!drag) return;
      event.dataTransfer.dropEffect=drag.source && drag.root===root?'move':'copy';
      host.classList.add('term-over');
    });
    host.addEventListener('dragleave',event=>{
      if (!host.contains(event.relatedTarget)) host.classList.remove('term-over');
    });
    host.addEventListener('drop',event=>{
      const drag=accept(event);
      if (!drag) return;
      drags.delete(doc);
      if (drag.source && drag.root===root) {
        set(drag.source,get(slot));
        set(slot,drag.part);
        redraw(drag.part);
      } else insert(slot,structuredClone(drag.part));
    });
  }
  const lean=level?.showTacticNames==='lean';
  const labels=lean ? {
    ref:msg('标识符','Identifier'),app:msg('函数应用','Application'),value:msg('Lean 项','Lean term')
  } : {
    ref:msg('依据','Fact'),app:msg('代入','Apply'),value:msg('值','Value')
  };
  for (const [kind,make] of [['ref',ref],['app',application],['value',value]]) {
    const tile=button(labels[kind],()=>insert(active,make()));
    tile.className='term-tile term-'+kind;
    draggable(tile,make);
    tray.append(tile);
  }
  const instruction=el('span','term-instruction',msg('拖入插槽，或选中插槽后点积木','Drag into a slot, or select a slot and tap a block'));
  node.append(tray,instruction,surface,status);
  function sourceField(part,slot) {
    const select=el('select','have-source');
    select.setAttribute('aria-label',lean?msg('选择标识符','Select an identifier'):msg('选择依据','Select a fact'));
    const option=(key,title)=>{
      const opt=el('option','',key||(lean?msg('选择标识符','Select an identifier'):msg('选择依据','Choose fact')));
      opt.value=key;opt.title=title;
      return opt;
    };
    select.append(option('',''));
    for (const [key,type] of names) select.append(option(key,type));
    if (part.name && !names.has(part.name)) select.append(option(part.name,all.get(part.name)||part.name));
    select.value=part.name;
    select.title=all.get(part.name)||'';
    select.addEventListener('change',()=>{
      if (!get(slot)) {
        if (!select.value) return;
        set(slot,part);
      }
      part.name=select.value;
      select.title=all.get(part.name)||'';
      selectReference(slot,part);
    });
    return select;
  }
  function render(owner,key,label,path='root',parent=null) {
    const host=el('div','term-slot');
    const slot={owner,key,node:host,path,parent};
    if(parent || (path==='root' && ['witness','exact'].includes(mode))) {
      slot.caption=el('div','term-expected');
      host.append(slot.caption);
    }
    const part=get(slot);
    slots.push(slot);
    dropTarget(slot);
    host.addEventListener('focusin',event=>{
      if (event.target.closest('.term-slot')===host) choose(slot);
    });
    host.addEventListener('click',event=>{
      if (event.target.closest('.term-slot')===host && !event.target.closest('button')) choose(slot);
    });
    if (!part) {
      const hole=button(label,()=>choose(slot),msg('选中插槽：{name}','Select socket: {name}',{name:label}));
      hole.className='term-hole';
      host.append(hole);
      if ((level?.tactics?.length || level?.learnerSupport) && names.size) {
        // Keep the drop target and expose the same choices directly on empty sockets.
        const part=ref();
        host.append(sourceField(part,slot));
      }
      return host;
    }
    const card=el('div','term-card term-'+part.kind);
    const bar=el('div','term-bar');
    const handle=button(labels[part.kind],()=>choose(slot));
    handle.className='term-handle';
    draggable(handle,()=>part,slot);
    const remove=button('×',()=>{
      set(slot,null);redraw();
    },msg('移除这块积木','Remove this block'));
    remove.className='term-remove';
    bar.append(handle,remove);
    card.append(bar);
    if(part.kind==='ref') {
      card.append(sourceField(part,slot));
    } else if(part.kind==='value') {
      const field=el('input','have-argument');
      field.type='text';field.spellcheck=false;field.autocomplete='off';
      field.setAttribute('aria-label',label);
      field.placeholder=pairInput && (slot.parent && typesFor(slot.parent)[slot.key]?.type==='R' || mode==='witness' && path==='root')?'(a,b)':msg('元素或表达式','Element or term');
      field.value=part.text;
      field.addEventListener('input',()=>{part.text=field.value;notify();});
      card.append(field);
    } else {
      const plus=button('+',()=>{
        part.args.push(null);
        redraw();
      },msg('添加参数','Add argument'));
      plus.className='term-add';
      bar.insertBefore(plus,remove);
      card.append(render(part,'fn',msg('放入依据','Function or fact'),path+'.fn'));
      part.args.forEach((_,index)=>{
        const param=typesFor(part)[index];
        const name=param && !param.anonymous ? param.name : msg('参数 {n}','Argument {n}',{n:index+1});
        const row=el('div','term-parameter');
        const number=el('span','term-index',String(index+1));
        number.title=name;
        row.append(number,render(part.args,index,name,path+'.'+index,part));
        {
          const minus=button('−',()=>{
            if(part.args.length===1) set(slot,part.fn);
            else part.args.splice(index,1);
            redraw();
          },
            msg('移除参数 {n}','Remove argument {n}',{n:index+1}));
          minus.className='term-minus';
          row.append(minus);
        }
        card.append(row);
      });
    }
    host.append(card);
    return host;
  }
  function redraw(inserted) {
    const selected=active && get(active);
    slots.length=0;
    const prompt=mode==='witness'?msg('放入元素','Insert a witness') :
      mode==='rw'?msg('放入等式','Insert an equality') :
      lean?msg('构造 Lean 项','Build a Lean term'):mode==='apply'?msg('放入定理','Insert a rule') : msg('放入结论','Insert expression');
    surface.replaceChildren(render(root,'term',prompt));
    const slot=inserted && slots.find(s=>get(s)===inserted);
    const hole=slots.find(s=>!get(s));
    choose(slot && inserted.kind!=='app' ? slot : hole || slots.find(s=>get(s)===selected) || slots[0]);
    if (slot && inserted.kind!=='app') {
      slot.node.querySelector('input,select')?.focus({preventScroll:true});
    }
    instruction.hidden=!!root.term;
    notify();
  }
  function pause(){
    generation++;clearTimeout(timer);controller?.abort();
    for (const q of questions.values()) q.abort();
    questions.clear();
  }
  return {
    node,pause,
    setTerm(part){root.term=part;redraw();},
    refresh:notify,
    destroy(){
      destroyed=true;pause();
    },
    update(context=[],settings={}){
      prefix=settings.prefix ?? '';
      target=settings.target ?? '';
      ready=settings.ready!==false;
      all=typeEnvironment(level,context);
      names=hypothesisLocations(context,level);
      params.clear();
      for (const [key,type] of all) {
        if (!names.has(key) && !['Prop','Type'].includes(type)) names.set(key,type);
        params.set(key,slotParams(key,type));
      }
      redraw();
    },
  };
}
