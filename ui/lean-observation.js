import {anonymousHeader} from './theorem-binders.js';
// Compile each candidate in a fresh anonymous example at the player's precise
// prefix. Isolate the active goal; other pending branches cannot cause a
// candidate to appear applicable. Observation never grants course progress.
const options = '\nset_option format.width 10000\nset_option pp.piBinderTypes true\nset_option pp.piBinderNames true\n';

export function observationFile(level, declarations = '') {
  const lines = (level.prelude + options + declarations).split('\n');
  return {
    check(term) {
      lines.push('#check @' + term);
      return lines.length;
    },
    example(prefix, commands) {
      const header = lines.length + 2;
      lines.push('', ...anonymousHeader(level.theoremHeader).split('\n'));
      if (prefix.trim()) lines.push(...prefix.split('\n').map(line => '  ' + line));
      lines.push('  focus');
      const focus = lines.length;
      const positions = commands.map(command => {
        lines.push('    ' + command);
        return lines.length;
      });
      return {header, focus, positions, last:lines.length};
    },
    source: () => lines.join('\n') + '\n',
  };
}

export function observationErrors(diagnostics, row) {
  // Leaving the containing example open is intentional. A failed branch or
  // invalid command inside the learner's prefix is still an actual error.
  return diagnostics.filter(d => d.severity === 'error' && d.line >= row.header && d.line <= row.last
    && !(d.line === row.header && /^unsolved goals\b/u.test(d.message)));
}
