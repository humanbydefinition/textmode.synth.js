/**
 * Shared runtime types for the extensibility layer.
 */

import type { SynthSource } from '../core/SynthSource';

/**
 * Standalone source function returned for a registered `src`-type transform.
 *
 * @category Custom transforms
 */
export type SourceFunction = (...args: unknown[]) => SynthSource;

/**
 * Options controlling conflict handling and global exposure for `setFunction()` registration.
 *
 * @category Custom transforms
 */
export interface ExtensionOptions {
	/**
	 * Conflict policy when a public name is already registered.
	 */
	readonly conflict?: 'error' | 'replace';
	/**
	 * Whether a `src`-type definition is exposed as a browser global.
	 * `'auto'` exposes only when a browser global object exists.
	 */
	readonly exposeGlobal?: boolean | 'auto';
}

/**
 * Registration handle for a successful `setFunction()` call.
 *
 * `dispose()` restores the previous binding (method, source function, and
 * global property) and is idempotent. Disposing an older shadowed handle does
 * not remove a newer registration.
 *
 * @category Custom transforms
 */
export interface ExtensionRegistration {
	/**
	 * Public names registered by this call.
	 */
	readonly names: readonly string[];
	/**
	 * Standalone source functions for `src`-type definitions.
	 */
	readonly sources: Readonly<Record<string, SourceFunction>>;
	/**
	 * Revert this registration, restoring any previous bindings.
	 *
	 * @example
	 * ```js
	 * const registration = setFunction(definition);
	 * registration.dispose();
	 * ```
	 */
	dispose(): void;
}
