// A lesson opts in with literal subterms. Generate only Lean's single-site
// conv ... => simp, never an arbitrary tactic inside a conversion.
const id=/^[\p{L}_][\p{L}\p{M}\p{N}_'₀-₉]*$/u;
const word=/[\p{L}\p{M}\p{N}_'₀-₉]/u;

export function parseFocusedSimp(block,command) {
  if (!block?.simpExpressions || !command.startsWith('conv ')) return null;
  const m=/^conv(?: at (\S+))? in (?:\(occs := ([1-9]\d*)\) )?\((.+)\) => simp$/u.exec(command);
  if (!m || (m[1] && !id.test(m[1])) || !block.simpExpressions.includes(m[3])) return null;
  return {location:m[1] || '⊢', expression:m[3], index:Number(m[2] || 1)};
}

export function simpSpans(block,text,location='⊢') {
  if (!block?.simpExpressions || !text || (location!=='⊢' && !id.test(location))) return [];
  const spans=[];
  for(const expression of block.simpExpressions) {
    if (!expression) continue;
    const found=[];
    for(let start=text.indexOf(expression);start>=0;start=text.indexOf(expression,start+expression.length)){
      const end=start+expression.length;
      if ((word.test(expression[0]) && word.test(text[start-1] || '')) ||
          (word.test(expression.at(-1)) && word.test(text[end] || ''))) continue;
      found.push({start,end});
    }
    found.forEach(({start,end},i)=>{
      const label=expression+(found.length>1?' #'+(i+1):'');
      const at=location==='⊢'?'':' at '+location;
      const occurrence=found.length>1?'(occs := '+(i+1)+') ':'';
      spans.push({start,end,expression,label,command:'conv'+at+' in '+occurrence+'('+expression+') => simp'});
    });
  }
  let edge=0;
  return spans.sort((a,b)=>a.start-b.start || b.end-a.end).filter(span=>{
    if(span.start<edge) return false;
    edge=span.end;
    return true;
  });
}
