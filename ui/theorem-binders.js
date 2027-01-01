export function theoremBinders(header = '') {
  const source = header.replace(/^(?:theorem|(?:noncomputable\s+)?def)\s+\S+\s*/u, '');
  const rows = [];
  let start = 0, depth = 0;
  for (let i=0; i<source.length; i++) {
    if (!depth && source[i] === ':') break;
    if ('({['.includes(source[i])) {
      if (!depth) start=i+1;
      depth++;
    } else if (')}]'.includes(source[i]) && depth && !--depth) rows.push(source.slice(start,i));
  }
  return rows;
}

// Keep multiple data-construction probes in the same file anonymous.
export function anonymousHeader(header) {
  return header.replace(/^(?:theorem|(?:noncomputable\s+)?def) brickChallenge\b/u,'example');
}
