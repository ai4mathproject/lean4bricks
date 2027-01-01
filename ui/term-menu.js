import {msg} from '../i18n/ui.js';
import {readTerm,termText,application} from './term-bricks.js';
import {menuParams,typeEnvironment,parameterTypes} from './term-types.js';

function replace(tree,path,part) {
  if (!path.length) return part;
  const [index,...rest]=path;
  const args=tree.args.slice();
  args[index]=replace(args[index],rest,part);
  return application(tree.fn,args);
}

// Each menu edits a private tree. Only a complete expression goes back to
// the editor, in one change event (also for multi-argument applications).
function missing(tree,path=[]) {
  if (!tree) return path;
  if (tree.kind==='app') {
    for (const [i,arg] of tree.args.entries()) {
      const hole=missing(arg,[...path,i]);
      if (hole) return hole;
    }
  }
}

function button(doc,text,cls) {
  const node=doc.createElement('button');
  node.type='button';
  node.className=cls;
  node.textContent=text;
  return node;
}

export function syncTermFace(select,trigger,open) {
  const doc=select.ownerDocument;
  const tree=readTerm(select.value);
  const previous=trigger.nextElementSibling;
  if (previous?.classList.contains('term-parts')) {
    if (previous.dataset.source===select.value) return;
    previous.remove();
  }
  if (tree?.kind!=='app' || tree.fn.kind!=='ref') return;
  const parts=doc.createElement('span');
  parts.className='term-parts';
  parts.dataset.source=select.value;
  function append(node,host,path) {
    const nested=node.kind==='app';
    const text=termText(nested?node.fn:node);
    const group=doc.createElement('span');
    group.className='term-part';
    const pick=button(doc,text,'term-part-pick');
    pick.setAttribute('aria-label',msg('修改参数','Edit argument')+' '+termText(node));
    pick.setAttribute('aria-haspopup','menu');
    pick.addEventListener('click',e=>{e.stopPropagation();open(pick,path);});
    group.append(pick);
    if (nested) node.args.forEach((arg,i)=>append(arg,group,[...path,i]));
    host.append(group);
  }
  tree.args.forEach((arg,i)=>append(arg,parts,[i]));
  trigger.after(parts);
}

export function openTermMenu({root,select,anchor,path,getContext,level,advanced,commit,finish}) {
  const doc=root.ownerDocument, view=doc.defaultView;
  const canCompose=select.dataset.compose==='true';
  const types=typeEnvironment(level,getContext(select)??[]);
  const panels=[];
  const controller=new view.AbortController();
  const {signal}=controller;
  const fingerprint=()=>JSON.stringify([getContext(select),select.value,
    [...select.options].map(o=>[o.value,o.disabled,o.hidden,o.title])]);
  const initial=fingerprint();
  const options=[...select.options].filter(o=>!o.disabled && !o.hidden &&
    (o.value || (select.value && select.matches('.have-source'))) && !(select.matches('.have-templates') && !o.index));
  let timer;
  function trim(depth) {
    view.clearTimeout(timer);
    while (panels.length>depth) {
      const {node,owner}=panels.pop();
      owner.setAttribute('aria-expanded','false');
      node.remove();
    }
  }
  function close(focus=true) {
    if (signal.aborted) return;
    controller.abort();
    trim(0);
    finish();
    if (focus && anchor.isConnected) anchor.focus({preventScroll:true});
  }
  function refresh() {
    if (!root.contains(select) || !root.contains(anchor) || select.disabled ||
        select.closest('[hidden]') || fingerprint()!==initial) close(false);
  }
  function place(panel,owner,depth) {
    const row=owner.closest('.term-menu-row') ?? owner;
    const a=row.getBoundingClientRect(), b=panel.getBoundingClientRect();
    const width=view.innerWidth, height=view.innerHeight;
    let x=depth?a.right:a.left, y=depth?a.top-4:a.bottom+3;
    if (depth && x+b.width>width-6) x=a.left-b.width;
    if (!depth && y+b.height>height-6 && a.top>height-a.bottom) y=a.top-b.height-3;
    panel.style.left=Math.max(6,Math.min(x,width-b.width-6))+'px';
    panel.style.top=Math.max(6,Math.min(y,height-b.height-6))+'px';
  }
  function show(depth,owner,tree,at,focus) {
    refresh();
    if(signal.aborted || !owner.isConnected) return;
    trim(depth);
    const node=doc.createElement('div');
    node.className='term-menu';
    node.setAttribute('role','menu');
    node.setAttribute('aria-label',select.getAttribute('aria-label') || msg('选择依据','Select a fact'));
    panels.push({node,owner});
    owner.setAttribute('aria-expanded','true');
    const back=()=>{
      if(!depth) return close();
      trim(depth);
      owner.focus({preventScroll:true});
    };
    if (depth || at.length) {
      const parent=at.slice(0,-1).reduce((t,i)=>t.args[i],tree);
      const name=termText(parent.fn);
      const params=menuParams(name,types.get(name));
      const expected=parameterTypes(params,parent.args)[at.at(-1)]?.type;
      const heading=button(doc,(depth?'‹  ':'')+name+' · '+(at.at(-1)+1)+(expected?' : '+expected:''),'term-back');
      heading.addEventListener('click',back);
      node.append(heading);
    }
    const items=[];
    function item(text,action,cls='term-choice') {
      const pick=button(doc,text,cls);
      pick.setAttribute('role','menuitem');
      pick.tabIndex=-1;
      pick.addEventListener('click',action);
      items.push(pick);
      return pick;
    }
    function accept(next,owner) {
      const hole=missing(next);
      if(hole) return show(depth+1,owner,next,hole,true);
      const text=termText(next);
      if(text) {close();commit(null,text);}
    }
    // A curried application can itself be the desired function. Keep the
    // filled prefix when the learner explicitly leaves a trailing slot open.
    if (at.at(-1)>0) {
      const path=at.slice(0,-1), index=at.at(-1);
      const parent=path.reduce((t,i)=>t.args[i],tree);
      const prefix=application(parent.fn,parent.args.slice(0,index));
      const text=termText(prefix);
      if(text && parent.args.slice(index).every(x=>x===null)) {
        const submit=item(msg('使用当前项 {term}','Use {term} as is',{term:text}),()=>{
          refresh();
          if(!signal.aborted && node.isConnected) accept(replace(tree,path,prefix),submit);
        },'term-partial');
        node.append(submit);
      }
    }
    for(const option of options) {
      const name=option.value;
      const manual=option.dataset.manual || name===':manual';
      if(at.length && (manual || option.dataset.term)) continue;
      const type=types.get(name) || (option.title!==name ? option.title : '');
      const count=canCompose && !manual && types.has(name) ? menuParams(name,type).length : 0;
      const row=doc.createElement('div');
      row.className='term-menu-row';
      const pick=item(manual || !canCompose ? option.textContent : name,()=>{
        refresh();
        if(signal.aborted || !node.isConnected) return;
        if (!at.length) { close();commit(option);return; }
        accept(replace(tree,at,readTerm(name)),pick);
      });
      pick.dataset.value=name;
      if (type && !manual && type!==option.textContent) {
        const note=doc.createElement('small');
        note.textContent=type;
        pick.title=name+' : '+type;
        pick.append(note);
      }
      row.append(pick);
      function expand(keyboard) {
        if(!count || !node.isConnected) return;
        if (panels[depth+1]?.owner===pick) {
          if (keyboard) panels[depth+1].node.querySelector('[role=menuitem]')?.focus();
          return;
        }
        const fn=application(readTerm(name),Array(count).fill(null));
        show(depth+1,pick,replace(tree,at,fn),[...at,0],keyboard);
      }
      if(count) {
        pick.setAttribute('aria-haspopup','menu');
        pick.setAttribute('aria-expanded','false');
        const arrow=button(doc,'›','term-expand');
        arrow.tabIndex=-1;
        arrow.setAttribute('aria-label',msg('展开参数','Expand arguments')+' '+name);
        arrow.addEventListener('click',()=>expand(true));
        row.append(arrow);
        pick.addEventListener('keydown',e=>{
          if(e.key==='ArrowRight') {e.preventDefault();expand(true);}
        });
      }
      row.addEventListener('pointerenter',e=>{
        view.clearTimeout(timer);
        if(e.pointerType==='touch' || view.matchMedia?.('(pointer: coarse)')?.matches) return;
        timer=view.setTimeout(()=>count?expand(false):trim(depth+1),200);
      });
      row.addEventListener('pointerleave',()=>view.clearTimeout(timer));
      node.append(row);
    }
    node.append(item(msg('高级编辑…','Advanced…'),()=>{
      refresh();
      if (!signal.aborted && node.isConnected) {close();advanced();}
    },'term-advanced'));
    node.addEventListener('keydown',e=>{
      const index=items.indexOf(e.target);
      if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Enter','Escape','Home','End','Tab'].includes(e.key)) return;
      e.stopPropagation();
      if(e.key==='Tab') {close();return;}
      e.preventDefault();
      if(e.key==='Escape') return close();
      if(e.key==='ArrowLeft') return back();
      if(e.key==='ArrowRight') return;
      if(e.key==='Enter') return e.target.click();
      const i=e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
      trim(depth+1);
      items[i].focus();
    });
    node.addEventListener('scroll',()=>trim(depth+1));
    root.append(node);
    place(node,owner,depth);
    if(focus) items[0].focus({preventScroll:true});
  }
  function outside(e) {
    if(!anchor.contains(e.target) && !panels.some(p=>p.node.contains(e.target))) close(false);
  }
  doc.addEventListener('pointerdown',outside,{capture:true,signal});
  doc.addEventListener('click',outside,{capture:true,signal});
  view.addEventListener('resize',()=>close(false),{signal});
  doc.addEventListener('scroll',e=>{
    if(!panels.some(p=>p.node===e.target)) close(false);
  },{capture:true,signal});
  show(0,anchor,readTerm(select.value),path,true);
  return {select,close,refresh};
}
