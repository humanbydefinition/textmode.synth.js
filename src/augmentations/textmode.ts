/**
 * Type augmentations for textmode.js
 *
 * This module extends the TextmodeLayer and Textmodifier interfaces
 * when the textmode.synth.js package is imported.
 *
 * @module
 */

import type { SynthSource } from '../core/SynthSource';
import type {} from 'textmode.js/addon';

declare module 'textmode.js' {
	interface TextmodeLayer {
		/**
		 * Set a synth source on this layer.
		 *
		 * The layer renders procedurally generated characters and colors into its
		 * draw framebuffer before its draw callback runs, replacing any previous
		 * synth source. Pass a {@link SynthSource} chain or a factory function that
		 * returns one.
		 *
		 * @param source - A SynthSource chain or a factory function returning one
		 *
		 * @example
		 * {@includeCode ../../examples/TextmodeLayer/synth/sketch.js}
		 */
		synth(source: SynthSource | (() => SynthSource)): void;

		/**
		 * Remove the synth source from this layer.
		 *
		 * Disposes the compiled shader, any ping-pong framebuffers used for
		 * feedback effects, and the layer's synth state. After calling this method,
		 * the layer no longer renders synth content and continues drawing normally.
		 * Calling it on a layer without a synth is a no-op.
		 *
		 * @example
		 * {@includeCode ../../examples/TextmodeLayer/clearSynth/sketch.js}
		 */
		clearSynth(): void;

		/**
		 * Override the global BPM for array modulation on this layer.
		 *
		 * Layer tempo overrides the sketch tempo set by `t.bpm()` for modulated
		 * arrays evaluated on this layer, enabling polyrhythmic compositions where
		 * layers cycle at different speeds. Other layers keep the global tempo.
		 *
		 * @param value - BPM value (beats per minute) for this layer
		 *
		 * @example
		 * {@includeCode ../../examples/TextmodeLayer/bpm/sketch.js}
		 */
		bpm(value: number): void;
	}
}

declare module 'textmode.js/addon' {
	interface TextmodifierExtensions {
		/**
		 * Apply a synth source to the base layer.
		 *
		 * This is equivalent to calling `t.layers.base.synth(source)`; the chain
		 * renders into the base layer's draw framebuffer before its draw callback
		 * runs. Use `t.layers.base.clearSynth()` to remove it.
		 *
		 * @param source - A {@link SynthSource} chain or a factory function returning one
		 *
		 * @example
		 * {@includeCode ../../examples/Textmodifier/synth/sketch.js}
		 */
		synth(source: SynthSource | (() => SynthSource)): void;

		/**
		 * Set the global BPM for array modulation across this sketch.
		 *
		 * This sets the master tempo for all layers on the sketch. Modulated arrays
		 * advance faster at higher BPM values: at 60 BPM they advance 1 element per
		 * second, and at 120 BPM they advance 2 elements per second. Each layer can
		 * override this tempo with `layer.bpm(value)`.
		 *
		 * @param value - BPM value (beats per minute)
		 * @returns The BPM value that was set (for chaining)
		 *
		 * @example
		 * {@includeCode ../../examples/Textmodifier/bpm/sketch.js}
		 */
		bpm(value: number): number;

		/**
		 * Set the per-instance seed for deterministic randomness in synth chains.
		 *
		 * The seed applies to noise-based sources (`noise` and `voronoi`) on this
		 * sketch's layer chains unless the chain sets its own seed with
		 * `SynthSource.seed()`. Set to `null` to return to time-based animation.
		 *
		 * @param value - Seed value (any number) or `null` to disable
		 * @returns The seed value that was set
		 *
		 * @example
		 * {@includeCode ../../examples/Textmodifier/seed/sketch.js}
		 */
		seed(value: number | null): number | null;
	}
}
