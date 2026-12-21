import {observationFile,observationErrors} from './lean-observation.js';
import {remainingGoals} from '../proof.js';
import {parseSignature} from './lean-signature.js';
import {bindings} from './rewrite-scope.js';

const safeName=/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉.]*$/u;

// Ask Lean in a fresh example at the exact prefix, scoped to the first open
// goal. The anonymous example cannot produce the proof checker's witness.
export function makeTermProbe(compile) {
  return async (level,prefix,{text,mode,head,partial,command,arity=0},signal)=>{
    if(!text || /[\r\n;]|--|\/-|\b(?:sorry|admit|run_tac)\b/u.test(text)) return null;
    signal?.throwIfAborted();
    const doc=observationFile(level);
    const checked=head && safeName.test(head) ? doc.check(head) : 0;
    let tactic;
    const forward=mode==='apply' && command?.startsWith('apply ') && command.includes(' at ');
    if (forward) tactic=command;
    else if (mode==='witness') tactic=command?.startsWith('use ') ? command : 'refine Exists.intro ('+text+') ?_';
    else if (mode==='rw' && !partial) tactic=command;
    else if (mode==='rw' || mode==='have') tactic='have brickTermResult := '+text;
    else if (partial) tactic='refine '+text;
    else tactic=mode+' '+text;
    if (!tactic || /[\n\r;]/u.test(tactic)) return null;
    const row=doc.example(prefix,['trace_state',tactic,'trace_state']);
    // Reopen the outer arguments in a separate example so even filled slots
    // display the goal-specialized type, not just a generic binder name.
    let skeleton;
    if (mode==='witness') {
      skeleton=doc.example(prefix,['refine Exists.intro ?brickWitness ?_','trace_state']);
    } else if (!forward && (mode==='exact' || mode==='apply') && checked && arity) {
      const args=Array.from({length:arity},(_,i)=>'?brickParam'+i);
      skeleton=doc.example(prefix,['refine '+[head,...args].join(' '),'trace_state']);
    }
    const {diagnostics}=await compile(doc.source(),{levelId:level.id,trustedPreludeLength:level.prelude.length,signal});
    signal?.throwIfAborted();
    const messages=diagnostics ?? [];
    const states=i=>messages.filter(d=>d.line===row.positions[i] && d.severity==='info')
      .flatMap(d=>remainingGoals(d.message));
    const before=states(0)[0];
    if (!before) return null;
    const local=bindings(before.context);
    const decl=messages.find(d=>d.line===checked && d.severity==='info')?.message;
    const type=local.get(head) ?? (decl?.includes(' : ')?decl.slice(decl.indexOf(' : ')+3):null);
    const signature=type ? parseSignature(head,type) : null;
    const errors=observationErrors(messages,row);
    const issue=errors.find(d=>/type mismatch|function expected/i.test(d.message));
    const mismatch=issue?.message.match(/argument\s+([^\n]+)\s+has type\s+([^\n]+)\s+but is expected to have type\s+([^\n]+)/iu);
    const goals=states(2);
    const expected=new Map();
    for(const state of goals) {
      const key=state.name?.split('.').at(-1);
      if (key?.startsWith('brickSlot')) expected.set(key,state.target);
    }
    const outer=new Map();
    if (skeleton && !observationErrors(messages,skeleton).length) {
      const observations=messages.filter(d=>d.line===skeleton.positions[1] && d.severity==='info');
      for(const state of observations.flatMap(d=>remainingGoals(d.message))) {
        const key=state.name?.split('.').at(-1);
        if(key==='brickWitness') outer.set('root',state.target);
        const index=/^brickParam(\d+)$/u.exec(key);
        if(index) outer.set('root.'+index[1],state.target);
      }
    }
    return {signature,expected,outer,goals,ok:!errors.length,
      mismatch:mismatch && {term:mismatch[1].trim(),actual:mismatch[2].trim(),expected:mismatch[3].trim()},
      error:issue?.message || errors[0]?.message || ''};
  };
}
