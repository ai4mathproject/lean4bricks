import { andIntro, andTactic } from './and.js';
import { impIntro, impTactic } from './imp.js';
import { notIntro, notTactic } from './not.js';
import { orIntro, orTactic } from './or.js';
import { iffIntro, iffTactic } from './iff.js';

// This is the world order in the pinned upstream Game.lean.
export const logicLevels = [
  ...andIntro, ...andTactic, ...impIntro, ...impTactic, ...notIntro, ...notTactic,
  ...orIntro, ...orTactic, ...iffIntro, ...iffTactic,
];
