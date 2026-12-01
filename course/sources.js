// Published worlds in each pinned Game.lean, and the imports in their world files.
import {sourceByLevel as nngSources} from './nng.compiled.mjs';
const logic = 'https://github.com/Trequetrum/lean4game-logic/blob/40ceec5f3ca5dce6cec2800b8f5e4927631ca2da';
const logicTopics = [['and', 'And', 8], ['imp', 'Imp', 9], ['not', 'Not', 12], ['or', 'Or', 8], ['iff', 'Iff', 7]];

export const sourceByLevel = new Map(nngSources);
for (const [prefix, name, count] of logicTopics) {
  for (const track of ['Intro', 'Tactic']) {
    for (let i = 1; i <= count; i++) {
      const path = '/Game/Levels/' + name + track + '/L' + String(i).padStart(2, '0') + '.lean';
      sourceByLevel.set('logic-' + prefix + '-' + track.toLowerCase() + '-' + i, logic + path);
    }
  }
}
