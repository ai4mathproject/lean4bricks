import {observationFile, observationErrors} from './lean-observation.js';
import { remainingGoals } from '../proof.js';
import { facts, inventory } from './reference/catalog.js';

const id = /^[\p{L}_][\p{L}\p{N}\p{M}_'₀-₉]*(?:\.[\p{L}_][\p{L}\p{N}\p{M}_'₀-₉]*)*$/u;
const core = ['And.intro','Or.inl','Or.inr','Iff.intro','Exists.intro','True.intro','Eq.refl','Eq.symm','Eq.trans'];
const close = {'(':')','{':'}','[':']','⟨':'⟩','⦃':'⦄','«':'»'};
const noResult = reason => ({available:false,reason,matches:[],next:null});

function groupEnd(s, start) {
  const stack = [];
  for (let p = start; p < s.length; p++) {
    const ch = s[p];
    if (close[ch]) stack.push(close[ch]);
    else if (ch === stack.at(-1)) stack.pop();
    if (!stack.length) return p + 1;
  }
  return -1;
}

// Parse argument boundaries from Lean's own pretty-printer; never use this
// formatting code to decide whether a mathematical rule applies.
function words(s) {
  const out = [];
  for (let i = 0; i < s.length;) {
    if (/\s/u.test(s[i])) { i++; continue; }
    const start = i;
    while (i < s.length && !/\s/u.test(s[i])) {
      if (close[s[i]]) { i = groupEnd(s,i); if (i < 0) return []; }
      else i++;
    }
    out.push(s.slice(start,i));
  }
  return out;
}

function arrow(s) {
  for (let i=0;i<s.length;i++) {
    if (close[s[i]]) { const end = groupEnd(s,i); if(end<0) return -1; i=end-1; }
    else if (s[i]==='→') return i;
  }
  return -1;
}

function parseSignature(term,type) {
  const parameters = [];
  let rest = type.trim();
  const base = {term,type,parameters};
  while (rest) {
    if (rest.startsWith('∀ ')) {
      rest = rest.slice(2).trimStart();
      while (rest[0] !== ',') {
        if (!close[rest[0]]) return {...base,conclusion:rest,parsed:false};
        const end = groupEnd(rest,0);
        if (end<0) return {...base,conclusion:rest,parsed:false};
        const inner = rest.slice(1,end-1);
        const at = inner.indexOf(' : ');
        if (at < 0) return {...base,conclusion:rest,parsed:false};
        const names = inner.slice(0,at).trim().split(/\s+/u);
        if (names.some(n=>!id.test(n))) return {...base,conclusion:rest,parsed:false};
        parameters.push(...names.map(name=>({name,type:inner.slice(at+3),implicit:rest[0]!=='(',anonymous:name==='_'})));
        rest = rest.slice(end).trimStart();
      }
      rest = rest.slice(1).trimStart();
      continue;
    }
    const pos = arrow(rest);
    if (pos < 0) break;
    const left = rest.slice(0,pos).trim();
    let named = false;
    if (close[left[0]] && groupEnd(left,0) === left.length) {
      const inside = left.slice(1,-1), at = inside.indexOf(' : ');
      if (at > 0 && id.test(inside.slice(0,at))) {
        parameters.push({name:inside.slice(0,at),type:inside.slice(at+3),implicit:left[0]!=='('}); named=true;
      }
    }
    if (!named) parameters.push({name:'arg'+(parameters.length+1),type:left,implicit:false,anonymous:true});
    rest=rest.slice(pos+1).trimStart();
  }
  return {...base,conclusion:rest,parsed:true};
}

function validText(s) {
  return typeof s==='string' && s.trim() && !/[\n\r\u2028\u2029]/u.test(s) &&
    !/\b(?:sorry|admit|xyzzy|run_tac)\b/u.test(s) && !/--|\/-/u.test(s);
}
function headOf(term) {
  const first=words(term)[0]?.replace(/^@/u,'');
  return id.test(first || '') ? first : null;
}

async function context(level,prefix,operation,selected,compile,signal) {
  const known = new Set([...core,...(inventory[level.id] || []).map(index=>facts[index].name)]);
  const presets = new Set();
  for(const block of level.blocks || []) {
    if(!block.code.startsWith(operation+' ')) continue;
    for(const arg of block.args?.length ? block.args : ['']) {
      const move=block.code.replace('{arg}',typeof arg==='string'?arg:arg.value);
      if(!validText(move)) continue;
      presets.add(move);
      const name=headOf(move.slice(operation.length+1));
      if(name) known.add(name);
    }
  }
  if (selected && headOf(selected)) known.add(headOf(selected));
  const doc=observationFile(level), checked=new Map();
  for(const term of selected ? [headOf(selected)].filter(Boolean) : known) checked.set(term,doc.check(term));
  const row=doc.example(prefix,['trace_state']);
  const {diagnostics}=await compile(doc.source(),{levelId:level.id,trustedPreludeLength:level.prelude.length});
  signal.throwIfAborted();
  const faults=observationErrors(diagnostics,row);
  if(faults.length) return faults.every(d=>d.line===row.focus&&/no goals to be solved/i.test(d.message))
    ? {closed:true}:null;
  const at=diagnostics.find(d=>d.line===row.positions[0]&&d.severity==='info');
  const state=at&&remainingGoals(at.message)[0];
  if(!state) return null;
  const schemas = new Map(), locals=[];
  for(const [name,line] of checked) {
    const log=diagnostics.find(d=>d.line===line && d.severity==='info');
    if(!log) continue;
    const colon=log.message.indexOf(' : ');
    if(colon>=0) schemas.set(name,parseSignature(name,log.message.slice(colon+3)));
  }
  for(const line of state.context) {
    const colon=line.indexOf(' : ');
    if(colon<1) continue;
    for(const name of line.slice(0,colon).trim().split(/\s+/u)) {
      if(!id.test(name)) continue;
      const type=line.slice(colon+3).split(' := ')[0];
      locals.push(name);schemas.set(name,parseSignature(name,type));known.add(name);
    }
  }
  return {state,schemas,locals,presets,known};
}

function resultFor(diagnostics,row,tactic,schemas) {
  if(observationErrors(diagnostics,row).length) return null;
  const proofLog=diagnostics.find(d=>d.line===row.positions[0] && d.severity==='info' && d.message.includes('Try this:'));
  const expression=proofLog?.message.match(/(?:^|\n)\s*(?:\[apply\]\s*)?(?:exact|refine)\s+([\s\S]+)$/u)?.[1]?.trim();
  const state=diagnostics.find(d=>d.line===row.positions[1]&&d.severity==='info');
  if(!expression || !state) return null;
  const parts=words(expression);
  const term=parts[0]?.replace(/^@/u,'');
  const head=headOf(tactic.slice(tactic.indexOf(' ')+1));
  const schema=schemas.get(head)||schemas.get(term);
  const same=term && schema && (term===schema.term||term.endsWith('.'+schema.term)||schema.term.endsWith('.'+term));
  const args=same && parts.length===schema.parameters.length+1 ? parts.slice(1) : null;
  const assignments=args ? schema.parameters.map((p,i)=>({name:p.name,value:args[i]==='?_'?'?'+p.name:args[i],implicit:p.implicit})) : [];
  const openData=diagnostics.some(d=>d.line===row.positions[2]&&d.severity==='info'&&d.message==='brickApplicationDataGoal');
  return {tactic,term:head||term,schema,assignments,goals:remainingGoals(state.message),symbolic:openData,expression,args};
}

async function *attempt(level,prefix,commands,schemas,compile,signal) {
  const batch=12;
  for(let i=0;i<commands.length;i+=batch) {
    signal.throwIfAborted();
    const doc=observationFile(level);
    const cases=commands.slice(i,i+batch).map(item=>({item,row:doc.example(prefix,[
      'set_option pp.explicit true in show_term '+item.tactic, 'trace_state',
      'all_goals (first | apply (fun {p : Prop} (hp : p) => hp) | trace "brickApplicationDataGoal")',
    ])}));
    const {diagnostics}=await compile(doc.source(),{levelId:level.id,trustedPreludeLength:level.prelude.length});
    signal.throwIfAborted();
    for(const {item,row} of cases) {
      const candidate=resultFor(diagnostics,row,item.tactic,schemas);
      if(candidate) yield {item,candidate};
    }
  }
}

function argument(s) { return /^[\p{L}\p{N}_@'₀-₉.]+$/u.test(s)||s.startsWith('(')&&groupEnd(s,0)===s.length?s:'('+s+')'; }
function build(op,root,schema,selected,args) {
  const pieces=[root];
  schema.parameters.forEach((p,i)=>{
    if(p.implicit && selected.has(i)) pieces.push('('+p.name+' := '+selected.get(i)+')');
  });
  if(op==='apply' && !schema.parameters.some(p=>!p.implicit && p.anonymous)){
    schema.parameters.forEach((p,i)=>{
      if(!p.implicit&&selected.has(i)) pieces.push('('+p.name+' := '+selected.get(i)+')');
    });
  }else{
    const explicit=schema.parameters.map((p,i)=>p.implicit?-1:i).filter(i=>i>=0);
    const last=op==='apply'?explicit.findLastIndex(i=>selected.has(i)):explicit.length-1;
    for(let j=0;j<=last;j++){
      const i=explicit[j],given=selected.get(i),inferred=args?.[i];
      if (given) pieces.push(argument(given));
      else if (!inferred || inferred==='?_') pieces.push('?_');
      else pieces.push(id.test(inferred) || /^\d+$/u.test(inferred) ? inferred : '_');
    }
  }
  return op+' '+pieces.join(' ');
}

async function *enumerate(level,prefix,op,selected,ctx,compile,signal) {
  const emitted=new Set(), visited=new Set(), tried=new Set(), seenProofs=new Set(), expanded=new Set();
  function display(item) {
    if(item.symbolic || (op === 'exact' && item.goals.length) || emitted.has(item.tactic)) return null;
    const proofKey = JSON.stringify([item.term,item.expression,item.goals.map(g=>g.target)]);
    if (seenProofs.has(proofKey)) return null;
    seenProofs.add(proofKey);
    emitted.add(item.tactic);
    const {tactic,term,assignments,goals,expression}=item;
    return {tactic,term,assignments,goals,expression,before:ctx.state.target};
  }
  const head=selected && headOf(selected);
  const direct = selected ? [op+' '+selected] : [...ctx.presets,...ctx.locals.map(n=>op+' '+n)];
  for await(const {candidate} of attempt(level,prefix,[...new Set(direct)].map(tactic=>({tactic})),ctx.schemas,compile,signal)){
    const value=display(candidate);if(value)yield value;
  }
  const roots=selected ? (head && head===selected.replace(/^@/,'')?[head]:[]) : [...ctx.known].filter(n=>ctx.schemas.has(n));
  let frontier=roots.map(root=>({root,selected:new Map(),tactic:'apply '+root}));
  while(frontier.length) {
    signal.throwIfAborted();
    const following=[], output=[];
    for await (const {item,candidate} of attempt(level,prefix,frontier,ctx.schemas,compile,signal)) {
      if(op==='apply'){const value=display(candidate);if(value)yield value;}
      const schema=ctx.schemas.get(item.root),args=candidate.args;
      if(!schema?.parsed||!args)continue;
      const stateKey = JSON.stringify([item.root,candidate.expression,candidate.goals]);
      if(expanded.has(stateKey))continue;
      expanded.add(stateKey);
      if(op!=='apply' && !candidate.symbolic && (op!=='exact'||!candidate.goals.length)) {
        const tactic=build(op,item.root,schema,item.selected,args);
        if(!emitted.has(tactic)&&!tried.has(tactic)){tried.add(tactic);output.push({tactic});}
      }
      const holes=args.flatMap((v,i)=>v==='?_'&&!item.selected.has(i)?[i]:[]);
      // Later premises can infer earlier dependent arguments (e.g. the
      // witness of Exists.intro). Explore every remaining slot, using Lean
      // itself to eliminate incompatible local terms.
      for(const i of holes){
        for(const local of ctx.locals){
          const selection=new Map(item.selected);selection.set(i,local);
          const tactic=build('apply',item.root,schema,selection,args);
          if(visited.has(tactic))continue;
          visited.add(tactic);following.push({root:item.root,selected:selection,tactic});
        }
      }
    }
    for await(const {candidate} of attempt(level,prefix,output,ctx.schemas,compile,signal)){
      const value=display(candidate);if(value)yield value;
    }
    frontier=following;
  }
}

// The explicit proof printer exposes every argument, including hidden ones,
// but prints arithmetic via its implementation constants. Ask Lean to pretty
// print those very terms as local let-values for the learner's display.
async function readableAssignments(level, prefix, matches, cache, compile, signal) {
  const values = new Set(matches.flatMap(m=>m.assignments.map(a=>a.value)));
  const pending = [...values].filter(v => !cache.has(v) && v.includes('@') && !v.includes('?_'));
  if (!pending.length) return;
  signal.throwIfAborted();
  const doc = observationFile(level);
  const rows = pending.map(value => doc.example(prefix,[
    'let brAppDisplayed := ' + value.replaceAll('\n',' '),
    'set_option pp.proofs true in trace_state',
  ]));
  const {diagnostics} = await compile(doc.source(),{levelId:level.id,trustedPreludeLength:level.prelude.length});
  signal.throwIfAborted();
  pending.forEach((value,i) => {
    const row = rows[i];
    const log = diagnostics.find(d=>d.line===row.positions[1] && d.severity==='info');
    const line = log && remainingGoals(log.message)[0]?.context.findLast(s=>s.startsWith('brAppDisplayed : '));
    const split = line?.indexOf(' := ') ?? -1;
    cache.set(value, !observationErrors(diagnostics,row).length && split!==-1 ? line.slice(split+4) : value);
  });
}

export function makeApplicationMatchChecker(compile) {
  let cachedLevel;
  const sessions = new Map();

  async function page(session, level, prefix, op, selected, schemaOnly, start) {
    const {signal} = session.controller;
    signal.throwIfAborted();
    if (!session.initialized) {
      session.ctx = await context(level,prefix,op,selected,compile,signal);
      session.initialized = true;
    }
    const ctx = session.ctx;
    if (!ctx) return noResult('unknown-proof-state');
    if (ctx.closed) return {available:true, matches:[], next:null};
    const schema = selected ? ctx.schemas.get(headOf(selected)) : undefined;
    if (schemaOnly) return schema ? {available:true, schema, matches:[], next:null} : noResult('unknown-declaration');
    session.stream ??= enumerate(level,prefix,op,selected,ctx,compile,signal);
    const pageSize = 12;
    const last = start + pageSize - 1;
    // Require a genuine lookahead. Later page requests continue the suspended
    // Lean-verified search instead of rerunning all earlier choices.
    while (!session.done && session.matches.length <= last) {
      signal.throwIfAborted();
      const next = await session.stream.next();
      if (next.done) session.done = true;
      else session.matches.push(next.value);
    }
    const results = session.matches.slice(start-1,last);
    await readableAssignments(level,prefix,results,session.pretty,compile,signal);
    const matches = results.map(m => ({...m,assignments:m.assignments.map(a=>({...a,value:session.pretty.get(a.value) ?? a.value}))}));
    return {available:true, schema, matches, next:session.matches.length > last ? last+1 : null};
  }

  return async (level,prefix='',base='',{start=1,signal,schemaOnly=false}={}) => {
    signal?.throwIfAborted();
    if (level !== cachedLevel) { sessions.clear(); cachedLevel=level; }
    if (!validText(base) || !Number.isSafeInteger(start) || start<1 || !Number.isSafeInteger(start+12)) return noResult('unsupported-application');
    const command = /^\s*(apply|refine|exact)(?:\s+(.+?))?\s*$/u.exec(base);
    if (!command) return noResult('unsupported-application');
    const [,op,selected] = command;
    if (schemaOnly && (!selected || !headOf(selected))) return noResult('select-rule');
    const key = JSON.stringify([prefix,base,schemaOnly]);
    let session = sessions.get(key);
    if (!session) {
      session = {controller:new AbortController(), readers:0, matches:[], pretty:new Map(), chain:Promise.resolve()};
      if (sessions.size >= 12) sessions.delete(sessions.keys().next().value);
      sessions.set(key,session);
    }
    session.readers++;
    const result = session.chain.then(() => page(session, level, prefix, op, selected, schemaOnly, start));
    session.chain = result.then(() => {}, () => {});
    let cancel;
    try {
      if (!signal) return await result;
      const stopped = new Promise((_,reject) => {
        cancel = () => reject(signal.reason);
        signal.addEventListener('abort',cancel,{once:true});
      });
      return await Promise.race([result,stopped]);
    } catch (error) {
      if (!signal?.aborted && sessions.get(key) === session) sessions.delete(key);
      throw error;
    } finally {
      if (cancel) signal.removeEventListener('abort',cancel);
      if (--session.readers === 0 && signal?.aborted) {
        session.controller.abort();
        if (sessions.get(key) === session) sessions.delete(key);
      }
    }
  };
}
