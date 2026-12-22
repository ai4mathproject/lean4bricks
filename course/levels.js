import {withTacticLabels} from '../ui/tactic-labels.js';
// The NNG demo is built from the standalone Lean-authored course.
import {levels as nngLevels} from './nng.compiled.mjs';
import {logicLevels} from './logic/index.js';

export const levels = [...nngLevels, ...logicLevels].map(withTacticLabels);
