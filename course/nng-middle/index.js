import { powerLevels } from './power.js';
import { implicationLevels } from './implication.js';
import { advancedAdditionLevels } from './advanced-addition.js';

export const middleLevels = [...powerLevels, ...implicationLevels, ...advancedAdditionLevels];
