/**
 * @packageDocumentation
 *
 * Create shader-backed, live-coded textmode scenes by composing generators and
 * transforms into a {@link SynthSource} chain.
 *
 * ## Sketch workflow
 *
 * 1. Add {@link SynthPlugin} to the sketch's plugins.
 * 2. Start a chain with a source generator such as {@link noise} or {@link osc}.
 * 3. Shape it with coordinate, color, combination, and modulation transforms.
 * 4. Route the result to character, foreground-color, and cell-color channels
 *    with {@link char}, {@link charColor}, {@link cellColor}, and {@link paint}.
 * 5. Apply the completed chain with `t.synth(source)`.
 *
 * Use {@link src} for feedback, layer, image, or video sampling. Parameters
 * accept values, callbacks that receive {@link SynthContext}, or modulated
 * arrays for time-based motion.
 *
 * ## Origins
 *
 * textmode.synth.js adapts the compositional approach of
 * [hydra-synth](https://github.com/hydra-synth/hydra-synth) by
 * [Olivia Jack](https://github.com/ojack) for the
 * [textmode.js](https://github.com/humanbydefinition/textmode.js) ecosystem.
 *
 * @example
 * ```javascript
 * const t = textmode.create({
 *   width: window.innerWidth,
 *   height: window.innerHeight,
 *   plugins: [SynthPlugin]
 * });
 *
 * const synth = noise(8)
 *   .rotate(0.2)
 *   .kaleid(5)
 *   .charColor(osc(6, 0.1, 1.2))
 *   .cellColor(osc(6, 0.1, 1.2).invert())
 *   .charMap('@#%*+=-:. ');
 *
 * t.synth(synth);
 *
 * t.windowResized(() => {
 *   t.resizeCanvas(window.innerWidth, window.innerHeight);
 * });
 * ```
 *
 * @categoryDescription Workflow
 * The plugin that enables synthesis on textmode.js layers.
 *
 * @categoryDescription Synthesis Chains
 * The chainable source object that records transforms for shader compilation.
 *
 * @categoryDescription Extensibility
 * Register custom transform and source definitions with setFunction.
 *
 * @categoryDescription Sources & Sampling
 * Functions that start a chain from procedural patterns, feedback, layers, or media.
 *
 * @categoryDescription Output Channels
 * Functions that route synthesized values to characters, foreground colors, and cell colors.
 *
 * @categoryDescription Parameter Modulation
 * Values, callbacks, context, easing, and arrays for time-varying synth parameters.
 *
 * @categoryDescription Live-Coding Errors
 * Hooks for reporting invalid or failed dynamic parameter evaluation without stopping rendering.
 *
 * @showCategories
 */

// Initialize the synth system (runs on import)
import './bootstrap.js';

// Extend textmode.js interfaces (imported for side effects)
import './augmentations/index.js';

import { SynthPlugin } from './plugin/index.js';
export { SynthPlugin };

import { SynthSource } from './core/SynthSource.js';
export { SynthSource };

export type { SynthParameterValue, SynthContext } from './core/types.js';

import {
	cellColor,
	char,
	charColor,
	gradient,
	moire,
	noise,
	osc,
	paint,
	plasma,
	shape,
	solid,
	src,
	voronoi,
} from './api/index.js';
export { cellColor, char, charColor, gradient, moire, noise, osc, paint, plasma, shape, solid, src, voronoi };

import { EASING_FUNCTIONS } from './utils/ArrayUtils.js';
export { EASING_FUNCTIONS };
export type { ModulatedArray, EasingFunction } from './utils/ArrayUtils.js';

// Error handling for live coding environments
import { setGlobalErrorCallback } from './utils/SafeEvaluator.js';
export { setGlobalErrorCallback };
export type { DynamicErrorCallback } from './utils/SafeEvaluator.js';

// Transform extensibility
import { setFunction } from './extensions/public.js';
export { setFunction };

export type { SynthTransformType, TransformInput } from './core/types.js';
export type { TransformDefinition } from './transforms/TransformDefinition.js';
export type { ExtensionOptions, ExtensionRegistration, SourceFunction } from './runtime/types.js';

import type { TextmodePlugin } from 'textmode.js';

// Installed on `window` only by an explicit `exposeSynthGlobals()` call.
declare global {
	interface Window {
		SynthPlugin?: TextmodePlugin;
		SynthSource?: typeof SynthSource;
		cellColor?: typeof cellColor;
		char?: typeof char;
		charColor?: typeof charColor;
		gradient?: typeof gradient;
		moire?: typeof moire;
		noise?: typeof noise;
		osc?: typeof osc;
		paint?: typeof paint;
		plasma?: typeof plasma;
		shape?: typeof shape;
		solid?: typeof solid;
		src?: typeof src;
		voronoi?: typeof voronoi;
		setGlobalErrorCallback?: typeof setGlobalErrorCallback;
		setFunction?: typeof setFunction;
		EASING_FUNCTIONS?: typeof EASING_FUNCTIONS;
	}
}

// Browser-global exposure is opt-in. Importing this package never writes to
// `window`: ESM consumers use the named exports above, and UMD consumers use
// the `TextmodeSynth` bundle namespace. Live-coding hosts that expect bare
// globals (for example `noise(...)` without imports) call
// {@link exposeSynthGlobals} explicitly and {@link restoreSynthGlobals} to
// restore the host page's previous property descriptors.
import { GlobalExposureAdapter } from './runtime/GlobalExposureAdapter.js';

const synthGlobalExposure = new GlobalExposureAdapter();

const SYNTH_GLOBALS: ReadonlyArray<readonly [string, unknown]> = [
	['SynthPlugin', SynthPlugin],
	['SynthSource', SynthSource],
	['cellColor', cellColor],
	['char', char],
	['charColor', charColor],
	['gradient', gradient],
	['moire', moire],
	['noise', noise],
	['osc', osc],
	['paint', paint],
	['plasma', plasma],
	['shape', shape],
	['solid', solid],
	['src', src],
	['voronoi', voronoi],
	['setGlobalErrorCallback', setGlobalErrorCallback],
	['setFunction', setFunction],
	['EASING_FUNCTIONS', EASING_FUNCTIONS],
];

/**
 * Install synth entry points as browser globals for live-coding hosts.
 *
 * Records the previous descriptor of every name it replaces; call
 * {@link restoreSynthGlobals} (or the returned function) to restore the host
 * page's original values. Each returned function is idempotent. Overlapping
 * handles unwind in stack order; restoring an outer handle first marks it for
 * removal after inner handles restore. Calling {@link restoreSynthGlobals}
 * restores every active handle, and their returned functions then do nothing.
 * Safe to call when no `window` exists (Node.js): exposure is skipped entirely.
 *
 * @returns Idempotent restore function that undoes this exposure.
 *
 * @example
 * ```ts
 * import { exposeSynthGlobals } from 'textmode.synth.js';
 *
 * const restore = exposeSynthGlobals();
 * // Bare globals such as `noise` and `osc` are now available to evaluated sketches.
 * restore();
 * ```
 */
export function exposeSynthGlobals(): () => void {
	return synthGlobalExposure.exposeMany(SYNTH_GLOBALS);
}

/**
 * Restore browser globals overwritten by {@link exposeSynthGlobals}.
 *
 * Restores all active handles and their names in reverse exposure order.
 * Returned restore functions become no-ops after this call.
 *
 * @example
 * ```ts
 * import { exposeSynthGlobals, restoreSynthGlobals } from 'textmode.synth.js';
 *
 * exposeSynthGlobals();
 * restoreSynthGlobals();
 * ```
 */
export function restoreSynthGlobals(): void {
	synthGlobalExposure.restoreAll();
}
