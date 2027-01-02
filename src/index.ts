/**
 * @packageDocumentation
 *
 * Create shader-backed, live-coded textmode scenes by composing generators and
 * transforms into a {@link SynthSource} chain.
 *
 * ## Sketch workflow
 *
 * 1. Add {@link SynthPlugin} to the sketch's plugins.
 * 2. Start a {@link SynthSource} with a generator such as {@link noise} or {@link osc}.
 * 3. Shape it with coordinate, color, combination, and modulation transforms.
 * 4. Route the result to character, foreground-color, and cell-color channels
 *    with {@link char}, {@link charColor}, {@link cellColor}, and {@link paint}.
 * 5. Apply the completed chain with `t.synth(source)`, which attaches it to the
 *    base layer, or with `layer.synth(source)` for another managed layer. The
 *    chain renders to that layer's draw framebuffer before the layer's draw
 *    callback runs.
 *
 * Use {@link src} for feedback, layer, image, or video sampling. Parameters
 * accept values, callbacks that receive {@link SynthContext}, or modulated
 * arrays for time-based motion.
 *
 * ## Browser globals
 *
 * ES module imports leave browser globals unchanged. Loading the UMD bundle
 * as a classic browser script exposes `TextmodeSynth` and provides aliases
 * such as `SynthPlugin`, `noise` and `osc` when those names are free.
 * Installing {@link SynthPlugin} adds methods to the sketch and its layers.
 *
 * Live-coding hosts can call {@link exposeSynthGlobals} to install temporary
 * browser globals. Call the returned cleanup function to undo that exposure,
 * or {@link restoreSynthGlobals} to undo all active exposures.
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
 * @categoryDescription Core workflow
 * Install the plugin and build a chain that renders to a layer.
 *
 * @categoryDescription Sources & sampling
 * Start with a pattern, a solid color or a sampled input.
 *
 * @categoryDescription Output channels
 * Set the character, foreground color or cell background from a source.
 *
 * @categoryDescription Parameter modulation
 * Animate parameters with callbacks, arrays and easing functions.
 *
 * @categoryDescription Custom transforms
 * Define inputs, register a transform and manage its lifetime.
 *
 * @categoryDescription Global helpers
 * Expose functions temporarily and restore the previous globals.
 *
 * @categoryDescription Live coding errors
 * Handle errors from dynamic parameter evaluation.
 *
 * @showCategories
 */

// Initialize the synth system (runs on import)
import './bootstrap';

// Extend textmode.js interfaces (imported for side effects)
import './augmentations';

import { SynthPlugin } from './plugin';
export { SynthPlugin };

import { SynthSource } from './core/SynthSource';
export { SynthSource };

export type { SynthParameterValue, SynthContext } from './core/types';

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
} from './api';
export { cellColor, char, charColor, gradient, moire, noise, osc, paint, plasma, shape, solid, src, voronoi };

import { EASING_FUNCTIONS } from './utils/ArrayUtils';
export { EASING_FUNCTIONS };
export type { ModulatedArray, EasingFunction } from './utils/ArrayUtils';

// Error handling for live coding environments
import { setGlobalErrorCallback } from './utils/SafeEvaluator';
export { setGlobalErrorCallback };
export type { DynamicErrorCallback } from './utils/SafeEvaluator';

// Transform extensibility
import { setFunction } from './extensions/public';
export { setFunction };

export type { SynthTransformType, TransformInput } from './core/types';
export type { TransformDefinition } from './transforms/TransformDefinition';
export type { ExtensionOptions, ExtensionRegistration, SourceFunction } from './runtime/types';

import type { TextmodePlugin } from 'textmode.js';

// These types cover classic UMD aliases and explicit exposeSynthGlobals() calls.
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

// The classic UMD build provides legacy aliases. Module consumers can opt in
// to temporary browser globals with exposeSynthGlobals().
import { GlobalExposureAdapter } from './runtime/GlobalExposureAdapter';

const synthGlobalExposure = new GlobalExposureAdapter();

const SYNTH_GLOBALS: readonly (readonly [string, unknown])[] = [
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
 * Explicitly expose synth entry points as temporary browser globals for live-coding hosts.
 *
 * This is separate from {@link SynthPlugin}, which installs instance methods on a
 * sketch without modifying browser globals. Each call records the previous
 * descriptor of every name it replaces; call {@link restoreSynthGlobals} (or the
 * returned function) to restore the host page's original values. Each returned
 * function is idempotent. Overlapping handles unwind in stack order; restoring
 * an outer handle first marks it for removal after inner handles restore.
 * Calling {@link restoreSynthGlobals} restores every active handle, and their
 * returned functions then do nothing. Safe to call when no `window` exists
 * (Node.js): exposure is skipped entirely.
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
 *
 * @category Global helpers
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
 *
 * @category Global helpers
 */
export function restoreSynthGlobals(): void {
	synthGlobalExposure.restoreAll();
}
