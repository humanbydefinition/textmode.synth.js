/**
 * Categories index - exports all transform categories.
 */

import { SOURCE_TRANSFORMS } from './sources.js';
import { COORD_TRANSFORMS } from './coordinates.js';
import { COLOR_TRANSFORMS } from './colors.js';
import { COMBINE_TRANSFORMS } from './combine.js';
import { COMBINE_COORD_TRANSFORMS } from './combineCoord.js';
import type { TransformDefinition } from '../TransformDefinition.js';

export { SOURCE_TRANSFORMS, COORD_TRANSFORMS, COLOR_TRANSFORMS, COMBINE_TRANSFORMS, COMBINE_COORD_TRANSFORMS };

/**
 * All built-in transforms combined.
 */
export const ALL_TRANSFORMS: TransformDefinition[] = [
	...SOURCE_TRANSFORMS,
	...COORD_TRANSFORMS,
	...COLOR_TRANSFORMS,
	...COMBINE_TRANSFORMS,
	...COMBINE_COORD_TRANSFORMS,
];
