/**
 * Public transform extension facade.
 *
 * {@link setFunction} is the single entry point for the extensibility API. It
 * registers transform and source definitions at runtime: pass one definition
 * or an array for an atomic batch install, and control replacement with the
 * `conflict` option.
 *
 * @module
 */

import type { TransformDefinition } from '../transforms/TransformDefinition';
import type { ExtensionOptions, ExtensionRegistration } from '../runtime/types';
import { getRuntime } from '../runtime/runtimeAccessor';

/**
 * Register custom transform or source definitions at runtime using Hydra's
 * `setFunction()` contract.
 *
 * Accepts a single {@link TransformDefinition} or an array of definitions
 * installed atomically (the whole batch validates before any state changes).
 * The default conflict policy is `replace`, so a definition can redefine a
 * built-in or an earlier registration; pass `{ conflict: 'error' }` to reject
 * name collisions instead. Previously created chains keep their captured
 * definition.
 *
 * A `src`-type definition becomes a standalone function returned in `sources`
 * and, in browser global mode, on `window`. Dispose the returned registration
 * to restore the previous bindings; disposal is idempotent.
 *
 * The example below registers `pleatFold`, a coordinate transform that folds
 * the sampling grid before the shader reads the source pattern.
 *
 * @param definitions - A single definition or an array of definitions
 * @param options - Conflict policy and global exposure
 * @returns A registration handle whose `dispose()` restores the prior bindings
 *
 * @category Custom transforms
 *
 * @example
 * {@includeCode ../../examples/CustomTransforms/setFunctionCoord/sketch.js}
 */
export function setFunction(
	definitions: TransformDefinition | readonly TransformDefinition[],
	options?: ExtensionOptions
): ExtensionRegistration {
	return getRuntime().install(definitions, {
		conflict: options?.conflict ?? 'replace',
		...pickExposeGlobal(options),
	});
}

function pickExposeGlobal(options?: ExtensionOptions): { exposeGlobal?: boolean | 'auto' } {
	return options?.exposeGlobal !== undefined ? { exposeGlobal: options.exposeGlobal } : {};
}
