/**
 * Shared runtime types for the extensibility layer.
 */

import type { SynthSource } from '../core/SynthSource.js';

/**
 * A standalone function that starts a source chain.
 *
 * @category Extensibility
 */
export type SourceFunction = (...args: unknown[]) => SynthSource;

/**
 * Options controlling a single or batch registration.
 *
 * @category Extensibility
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
 * Handle returned by a successful registration.
 *
 * `dispose()` restores the previous binding (method, source function, and
 * global property) and is idempotent. Disposing an older shadowed handle does
 * not remove a newer registration.
 *
 * @category Extensibility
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
