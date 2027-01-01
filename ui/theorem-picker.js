import {openTermMenu,syncTermFace} from './term-menu.js';
import {msg} from '../i18n/ui.js';
import {bindings,practiceContext} from './rewrite-scope.js';
import {describeRewrite,rewriteRules} from './rewrite-direction.js';

// The editor owns the actual options and their values, including named
// arguments, manual input and the direction of each rewrite. The picker is
// another view of those options. Browsing never calls the editor's onChange.
const fields=[
  'select[data-theorem]', 'select.application-results', 'select.rewrite-rule-select',
  'select.have-source', 'select.have-templates',
].join(',');
let sequence=0;

function choice(select,option,book,local,level) {
  const {value}=option;
  const manual=option.dataset.manual || value===':manual';
  const rewrite=select.matches('.rewrite-rule-select') ? rewriteRules(value) : null;
  const rule=rewrite?.rules.length===1 ? rewrite.rules[0] : null;
  const term=rule?.term ?? option.dataset.term ?? value.replace(/^(apply|exact|refine)\s+/u,'');
  const name=term.split(/\s+/u)[0].replace(/^@/u,'');
  const theorem=book.get(name);
  const type=local?.get(name) || (!theorem && option.title!==value && option.title);
  const fact=type && !theorem;
  const alias=theorem?.label || (level.courseLocale==='zh' && level.ruleLabels?.[name]);
  let label=option.textContent;
  if (alias && typeof alias==='string') {
    // Show explicit arguments, but keep inference placeholders out of the
    // mathematical title. The underlying option still contains the Lean term.
    const args=term.slice(term.split(/\s+/u)[0].length);
    label=alias+(/^(?:\s+_)+$/u.test(args)?'':args);
    if(rule) label=(rule.reverse?'← ':'→ ')+label;
    if(rewrite?.location) label+=' at '+rewrite.location;
    if(select.matches('.application-results')) label+=option.textContent.slice(value.length);
  }
  const group=manual || !value ? msg('其他','Other') : theorem?.group ||
    (fact ? msg('当前条件','Local context') : msg('定理与依据','Theorems and facts'));
  const signature=theorem?.signature || theorem?.declaration || (fact ? name+' : '+type : null);
  return {value,label,group,signature,theorem,rule,manual,selected:option.selected};
}

// A read-only check belongs to one proof prefix. Retiring a palette or
// changing the choices must also retire a pending result.
export function createMatchCheck(doc,buttonClass,describe) {
  const node=doc.createElement('div');
  node.className='theorem-checks';
  const button=doc.createElement('button');
  button.type='button';
  button.className=buttonClass;
  button.textContent=msg('查看匹配','Check matches');
  const status=doc.createElement('small');
  status.className='theorem-check-status';
  status.setAttribute('role','status');
  node.append(button,status);
  let request,controller;
  function update(next) {
    controller?.abort();
    request=next;
    node.hidden=!next;
    button.disabled=false;
    status.textContent='';
  }
  button.addEventListener('click',async()=>{
    if(!request || button.disabled) return;
    const task=new AbortController();
    controller=task;
    button.disabled=true;
    status.textContent=msg('检查中…','Checking…');
    let result;
    try { result=await request(task.signal); }
    catch { result=null; }
    if(task.signal.aborted || !node.isConnected) return;
    if(!result) {
      button.disabled=false;
      status.textContent=msg('暂时无法检查，可重试。','Unable to check. Try again.');
    } else status.textContent=describe(result);
  });
  return {node,update,destroy:()=>update(null)};
}

export function installTheoremPicker(root,{compact=false,getLevel,getTheorems,getContext,getMatchRequest,hideTooltip}) {
  const doc=root.ownerDocument, view=doc.defaultView;
  function el(tag,cls,text) {
    const node=doc.createElement(tag);
    node.className=cls;
    if(text) node.textContent=text;
    if(tag==='button') node.type='button';
    return node;
  }
  const triggers=new WeakMap();
  let level,book,active;
  function catalog() {
    const next=getLevel();
    if(level!==next) {
      level=next;
      book=new Map((getTheorems()??[]).map(t=>[t.name,t]));
    }
    return book;
  }
  function open(select,trigger) {
    active?.close();
    catalog();
    hideTooltip();
    select.dispatchEvent(new view.Event('theorem-open'));
    const dialog=el('dialog','theorem-picker');
    const title=msg('选择定理或依据','Choose a theorem or fact');
    dialog.setAttribute('aria-label',title);
    const header=el('div','theorem-heading');
    const op=select.closest('[data-proof-op]')?.dataset.proofOp;
    if(op) header.append(el('code','theorem-op',op));
    const closeButton=el('button','theorem-close','×');
    closeButton.setAttribute('aria-label',msg('关闭','Close'));
    header.append(el('strong','',title),closeButton);
    const content=el('div','theorem-content');
    const menu=el('div','theorem-menu');
    const search=el('input','theorem-search');
    search.type='search';
    search.placeholder=msg('搜索名称、公式或 Lean 名','Search by name, formula or Lean identifier');
    search.setAttribute('aria-label',search.placeholder);
    const list=el('div','theorem-choices');
    list.id='theorem-choices-'+(++sequence);
    search.setAttribute('aria-controls',list.id);
    menu.append(search,list);
    const detail=el('div','theorem-detail');
    const preview=el('div','theorem-preview');
    preview.setAttribute('aria-live','polite');
    const use=el('button','theorem-use',msg('选用','Choose'));
    detail.append(preview,use);
    content.append(menu,detail);
    dialog.append(header,content);
    root.append(dialog);
    trigger.setAttribute('aria-expanded','true');
    let items=[],current,previous;
    let matches;
    const help=createMatchCheck(doc,'theorem-check',result=>{
      matches=new Set(result.matches);
      for(const item of items) markMatch(item.button,item.value);
      return result.partial ? msg('部分选项未能检查','Some choices could not be checked')
        : matches.size ? msg('有 {n} 项可用','{n} applicable',{n:matches.size})
        : msg('没有直接匹配的选项','No direct matches');
    });
    function markMatch(button,value) {
      if(!matches?.has(value)) return;
      button.classList.add('theorem-match');
      button.append(el('span','theorem-match-label',msg('可用','Applicable')));
    }

    function close() {
      if(active?.select!==select) return;
      active=null;
      help.destroy();
      if(dialog.open) dialog.close?.();
      dialog.remove();
      trigger.setAttribute('aria-expanded','false');
      if(trigger.isConnected) trigger.focus({preventScroll:true});
    }
    function commit(item) {
      if(!item || !root.contains(select) || select.disabled || select.hidden) return;
      // A Lean lookup may have refreshed the menu while the card was open.
      const option=[...select.options].find(o=>o.value===item.value && !o.disabled && !o.hidden);
      if(!option) { refresh(); return; }
      close();
      option.selected=true;
      select.dispatchEvent(new view.Event('change',{bubbles:true}));
      if(root.contains(select)) sync(select);
    }
    function show(item) {
      if(current===item) return;
      if(current) {
        current.button.classList.remove('previewing');
        current.button.tabIndex=-1;
      }
      current=item;
      preview.replaceChildren();
      preview.scrollTop=0;
      use.disabled=!item;
      if(!item) return;
      item.button.classList.add('previewing');
      item.button.tabIndex=0;
      const {label,theorem,signature,rule,value}=item;
      preview.append(el('h3','',theorem?.label || label));
      if(theorem?.description) preview.append(el('p','theorem-summary',theorem.description));
      function section(caption,text,tag='p') {
        if(text) preview.append(el('strong','theorem-caption',caption),el(tag,'',text));
      }
      section(msg('已知','Given'),theorem?.given);
      section(msg('推出','Conclusion'),theorem?.conclusion);
      if(rule) {
        const sides=describeRewrite(value,level,getContext(select))?.rules[0]?.sides;
        section(rule.reverse ? msg('反向改写','Reverse rewrite') : msg('正向改写','Forward rewrite'),
          sides?.join(' → ') || value,'code');
      }
      if(!item.manual && value) section('Lean',signature || value,'code');
    }
    function render(rows) {
      const last=current?.value;
      list.replaceChildren();
      items=[];
      const groups=new Map();
      const query=search.value.trim().toLowerCase();
      for(const row of rows) {
        if(![row.label,row.value,row.group,row.signature,row.theorem?.conclusion].join(' ').toLowerCase().includes(query)) continue;
        if(!groups.has(row.group)) groups.set(row.group,[]);
        groups.get(row.group).push(row);
      }
      for (const [heading,group] of groups) {
        list.append(el('div','theorem-group',heading));
        for(const row of group) {
          const button=el('button','theorem-option',row.label);
          button.dataset.value=row.value;
          markMatch(button,row.value);
          button.tabIndex=-1;
          button.setAttribute('aria-pressed',String(row.selected));
          const item={...row,button};
          let touch=false;
          button.addEventListener('pointerdown',event=>{touch=event.pointerType==='touch';});
          button.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch') show(item);});
          button.addEventListener('focus',()=>show(item));
          button.addEventListener('click',event=>{
            if(touch || event.pointerType==='touch') { show(item); touch=false; }
            else commit(item);
          });
          list.append(button);
          items.push(item);
        }
      }
      if(!items.length) list.append(el('p','theorem-empty',msg('没有匹配的依据','No matching facts')));
      show(items.find(i=>i.value===last) ?? items.find(i=>i.selected) ?? items[0] ?? null);
      current?.button.scrollIntoView?.({block:'nearest'});
    }
    let rows=[];
    function refresh() {
      if(!root.contains(select) || select.closest('[hidden]') || select.disabled || level!==getLevel()) { close(); return; }
      const options=[...select.options].filter(o=>!o.disabled && !o.hidden &&
        (o.value || (select.value && select.matches('.have-source'))) && !(select.matches('.have-templates') && !o.index));
      const context=getContext(select);
      const next=options.some(o=>!o.dataset.manual && o.value && o.value!==':manual') ? getMatchRequest?.(select) : null;
      const key=JSON.stringify([context,next?.prefix,next?.destination,options.map(o=>[o.value,o.textContent,o.title,o.selected])]);
      if(previous===key) return;
      previous=key;
      matches=null;
      help.update(next ? signal=>next.check(rows.filter(row=>!row.manual && row.value).map(row=>row.value),signal) : null);
      if(next) menu.insertBefore(help.node,list);
      else help.node.remove();
      const local=bindings(practiceContext(level,context));
      rows=options.map(o=>choice(select,o,catalog(),local,level));
      if(rows[0]?.value==='') rows.push({...rows.shift(),label:msg('清空依据','Clear fact')});
      render(rows);
    }
    active={select,close,refresh};
    use.addEventListener('click',()=>commit(current));
    search.addEventListener('input',()=>render(rows));
    closeButton.addEventListener('click',close);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',e=>{if(e.target===dialog) close();});
    dialog.addEventListener('keydown',e=>{
      if(e.isComposing) return;
      if(e.key==='Escape') { e.preventDefault();close(); }
      if(e.key==='Enter' && e.target===search) { e.preventDefault();commit(current); }
      if(!items.length || !['ArrowUp','ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const next=items.indexOf(current)+(e.key==='ArrowUp'?-1:1);
      const item=items[(next+items.length)%items.length];
      show(item);
      item.button.focus();
    });
    if(dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open','');
    refresh();
    if(!view.matchMedia?.('(pointer: coarse)').matches) search.focus();
  }

  function launch(select,trigger,anchor=trigger,path=[]) {
    if (!compact) return open(select,trigger);
    if (active?.select===select && anchor.getAttribute('aria-expanded')==='true') return active.close();
    active?.close();
    catalog();
    hideTooltip();
    select.dispatchEvent(new view.Event('theorem-open'));
    active=openTermMenu({root,select,anchor,path,getContext,level,
      advanced:()=>open(select,trigger),
      finish:()=>{active=null;},
      commit(option,text) {
        if(option) {
          option.selected=true;
          select.dispatchEvent(new view.Event('change',{bubbles:true}));
        } else select.dispatchEvent(new view.CustomEvent('term-compose',{detail:text}));
        if(root.contains(select)) sync(select);
      }
    });
  }

  function sync(select) {
    let trigger=triggers.get(select);
    if(!trigger) {
      trigger=el('button','theorem-trigger');
      trigger.setAttribute('aria-haspopup',compact?'menu':'dialog');
      trigger.setAttribute('aria-expanded','false');
      trigger.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();launch(select,trigger);});
      if(compact) trigger.addEventListener('keydown',e=>{
        if(['ArrowDown','ArrowRight','Enter'].includes(e.key)) {
          e.preventDefault(); e.stopPropagation(); launch(select,trigger);
        }
      });
      select.after(trigger);
      select.classList.add('theorem-native');
      triggers.set(select,trigger);
    }
    const option=select.options[select.selectedIndex];
    const expression=compact && select.dataset.compose && option?.value && !option.disabled && !option.dataset.manual;
    const caption=expression ? option.value : option ? choice(select,option,catalog(),null,level).label : msg('选择依据…','Choose a fact…');
    if(compact && select.dataset.compose) syncTermFace(select,trigger,(anchor,path)=>launch(select,trigger,anchor,path));
    const face=expression && trigger.nextElementSibling?.classList.contains('term-parts')
      ? caption.split(/\s+/u)[0] : caption;
    if(trigger.textContent!==face) trigger.textContent=face;
    trigger.setAttribute('aria-label',[select.getAttribute('aria-label'),caption].filter(Boolean).join(' · '));
    trigger.disabled=select.disabled;
    trigger.hidden=select.hidden;
  }
  // Nested term slots and asynchronous rule matches are rendered independently
  // of the main game. Observe only the two editor subtrees, never the dialog.
  function refresh() {
    for(const select of root.querySelectorAll(fields)) sync(select);
    active?.refresh();
  }
  const observer=new view.MutationObserver(changes=>{
    for(const {target,addedNodes} of changes) {
      if(target.matches?.(fields)) sync(target);
      for(const node of addedNodes) {
        if(node.matches?.(fields)) sync(node);
        else node.querySelectorAll?.(fields).forEach(sync);
      }
    }
    active?.refresh();
  });
  for(const area of root.querySelectorAll('[data-palette],[data-steps]')) {
    observer.observe(area,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden']});
  }
  root.addEventListener('change',event=>{
    if(event.target.matches?.(fields)) sync(event.target);
  });
  return {refresh};
}
