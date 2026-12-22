import {withTacticLabels} from '../ui/tactic-labels.js';
// The NNG demo is built from the standalone Lean-authored course.
import {levels as nngLevels} from './nng.compiled.mjs';
import {logicLevels} from './logic/index.js';

// The natural-number course also uses witnesses for goals written x ≤ y,
// where there is no visible existential binder.
const naturals=nngLevels.map(level=>({...level,blocks:level.blocks.map(block=>
  block.code==='use {arg}'?{...block,witnessType:'Nat'}:block)}));
export const levels = [...naturals, ...logicLevels].map(withTacticLabels);
