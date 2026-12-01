// Generate a static index using the same Wasm and exercise environments as the browser.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {levels} from '../course/levels.js';
import {ruleIntroductions} from '../ui/rule-introductions.js';
import {worldGraphs} from '../ui/world-relations.js';
import {codeExamples} from '../ui/reference/tactics.js';
import {definitionSpecs} from '../ui/reference/definitions.js';
import {createNodeChecker} from './lean-node.mjs';

const structure = JSON.parse(await readFile(new URL('../i18n/courses/data/structure.json', import.meta.url), 'utf8'));
const world = id => id.replace(/-\d+$/,'');
const number = id => Number(id.split('-').at(-1));
const game = level => level.gameId || 'nng';
const first = {nng:{},logic:{}};
for (const [id, entries] of Object.entries(ruleIntroductions)) {
  for (const name of entries) (first[id.startsWith('logic-') ? 'logic' : 'nng'][name] ??= []).push(id);
}
for (const gid of ['nng','logic']) {
  for (const [name, doc] of Object.entries(structure.references[gid].theorems)) {
    if (!first[gid][name]) first[gid][name] = doc.intro ? [doc.intro] : [];
  }
}

const operations = level => level.blocks.map(b => [b.code,
  ...(b.args || []).map(a => typeof a === 'string' ? a : a.value)].join(' ')).join('\n');
const mentioned = new Map(levels.map(l=>[l.id,new Set(operations(l).match(/[A-Za-z_][\w']*/g) || [])]));
const signatures = [], unique = new Map(), byLevel = {};
const definitionTypes = [], definitionKeys = new Map(), defsByLevel = {};
const checker = await createNodeChecker();
try {
  for (const gid of ['nng','logic']) {
    const lessons = levels.filter(l=>game(l)===gid);
    const names = Object.keys(first[gid]).filter(n => /^[A-Za-z_][\w']*$/.test(n) && !/xyzzy|sorry|brickChallenge/.test(n));
    const definitions = definitionSpecs.filter(def=>def.origins[gid]);
    const standard = new Map();
    for (const level of lessons) {
      const location = world(level.id);
      const reachable = new Set([location]);
      for (let previous = 0; previous !== reachable.size;) {
        previous = reachable.size;
        for (const [from,to] of worldGraphs[gid].edges) if (reachable.has(to)) reachable.add(from);
      }
      if (!standard.has(level.prelude)) {
        const source = level.prelude + '\n' + [
          ...names.map(n=>'#check ' + n + '\n#check @' + n),
          ...definitions.map(def=>'#check ' + def.probe),
        ].join('\n');
        const diagnostics = (await checker.check(source, {levelId:level.id,trustedPreludeLength:level.prelude.length})).diagnostics;
        const start = level.prelude.split('\n').length + 1;
        const found = {}, defTypes = {};
        for (const d of diagnostics) {
          const offset = d.line - start, name = names[Math.floor(offset / 2)];
          if (offset >= names.length*2) {
            const definition=definitions[offset-names.length*2];
            if (definition && d.severity==='info') defTypes[definition.id]=d.message;
            continue;
          }
          if (!name || d.severity !== 'info') continue;
          const entry = found[name] ??= {};
          if (offset % 2 === 0) {
            entry.declaration = d.message.replace(/^\S+/, name);
          } else {
            const type = d.message.replace(/^@?[^\s:]+\s*:\s*/, '');
            if (d.message === type) throw new Error('Unexpected #check result: '+d.message);
            entry.signature = name + ' : ' + type;
          }
        }
        standard.set(level.prelude, {found,defTypes});
      }
      const {found:available,defTypes} = standard.get(level.prelude);
      defsByLevel[level.id] = [];
      for (const definition of definitions) {
        const primaryOrigin = definition.origins[gid];
        const origins = [primaryOrigin, ...(definition.otherOrigins?.[gid] || [])];
        const origin = origins.find(id => reachable.has(world(id)) &&
          (world(id) !== location || number(id) <= number(level.id)));
        if (!defTypes[definition.id] || !origin) continue;
        const record = {id:definition.id, signature:defTypes[definition.id],
          ...(origin === primaryOrigin ? {} : {origin})};
        const key=JSON.stringify(record);
        if (!definitionKeys.has(key)) {definitionKeys.set(key,definitionTypes.length);definitionTypes.push(record);}
        defsByLevel[level.id].push(definitionKeys.get(key));
      }
      const ids = [];
      for (const name of names) {
        if (!available[name]?.signature || !available[name]?.declaration || name === structure.levels[level.id].declared) continue;
        if (level.id === 'algorithm-5' && name === 'succ_inj') continue;
        const taught = first[gid][name].filter(id => reachable.has(world(id)) &&
          (world(id) !== location || number(id) <= number(level.id)));
        const local = taught.find(id=>world(id)===location);
        if (!taught.length && !mentioned.get(level.id).has(name)) continue;
        const origin = local || taught[0] || lessons.find(l=>mentioned.get(l.id).has(name))?.id;
        const record = {name, ...available[name], origin};
        const key = JSON.stringify(record);
        if (!unique.has(key)) {unique.set(key,signatures.length); signatures.push(record);}
        ids.push(unique.get(key));
      }
      byLevel[level.id] = ids;
    }
  }
  for (const sample of codeExamples) {
    const result = await checker.check(sample.header + '\n' + sample.body.split('\n').map(line=>'  '+line).join('\n'));
    if (!result.ok) throw new Error('Invalid '+sample.kind+' example: '+JSON.stringify(result.diagnostics));
  }
} finally { await checker.dispose(); }
const folder = new URL('../ui/reference/',import.meta.url);
await mkdir(folder,{recursive:true});
await writeFile(new URL('catalog.js',folder),
  '// Generated by scripts/build-reference.mjs using the pinned Wasm.\nexport const facts = '
  + JSON.stringify(signatures,null,2) + ';\nexport const inventory = ' + JSON.stringify(byLevel) + ';\n');
await writeFile(new URL('definition-inventory.js',folder),
  '// Generated by scripts/build-reference.mjs using the pinned Wasm.\nexport const types = '
  + JSON.stringify(definitionTypes,null,2) + ';\nexport const definitionsByLevel = ' + JSON.stringify(defsByLevel) + ';\n');
console.log(levels.length + ' Lean environments checked; ' + signatures.length + ' indexed rule signatures/origins.');
