/**
 * GlobalExposureAdapter - Exposes runtime source functions as browser globals.
 *
 * Each call owns one idempotent lifetime. Overlapping calls unwind in stack
 * order, including when a parent handle is restored before a child handle.
 * Restoring all handles marks every returned restore function inactive.
 */

type PreviousDescriptor = PropertyDescriptor | 'absent';

interface ExposureHandle {
	target: Record<string, unknown>;
	active: boolean;
	entries: ExposureEntry[];
}

interface ExposureEntry {
	name: string;
	previous: PreviousDescriptor;
	active: boolean;
}

function getGlobalTarget(): Record<string, unknown> | undefined {
	if (typeof window !== 'undefined') {
		return window as unknown as Record<string, unknown>;
	}
	return undefined;
}

function restoreDescriptor(target: Record<string, unknown>, name: string, previous: PreviousDescriptor): void {
	if (previous === 'absent') {
		delete target[name];
	} else {
		Object.defineProperty(target, name, previous);
	}
}

// A page property may be shared by the opt-in namespace and a dynamic
// source. They share descriptor history but own separate restore handles.
const pageStates = new WeakMap<object, Map<string, ExposureEntry[]>>();

export class GlobalExposureAdapter {
	private readonly _handles = new Set<ExposureHandle>();

	/** Expose a set of values atomically and return an idempotent restore handle. */
	public exposeMany(bindings: readonly (readonly [string, unknown])[]): () => void {
		const target = getGlobalTarget();
		if (!target) return () => undefined;

		const names = new Set<string>();
		const planned: Array<{ name: string; previous: PreviousDescriptor; value: unknown }> = [];
		for (const [name, value] of bindings) {
			if (names.has(name)) {
				throw new TypeError(`Global exposure contains the duplicate name "${name}".`);
			}
			names.add(name);

			const descriptor = Object.getOwnPropertyDescriptor(target, name);
			if (descriptor && !descriptor.configurable) {
				throw new TypeError(
					`Cannot expose global "${name}" because its existing property is not configurable.`
				);
			}
			planned.push({ name, previous: descriptor ?? 'absent', value });
		}

		const applied: typeof planned = [];
		try {
			for (const item of planned) {
				Object.defineProperty(target, item.name, {
					value: item.value,
					writable: true,
					configurable: true,
					enumerable: true,
				});
				applied.push(item);
			}
		} catch (error) {
			const rollbackErrors: unknown[] = [];
			for (const item of [...applied].reverse()) {
				try {
					restoreDescriptor(target, item.name, item.previous);
				} catch (rollbackError) {
					rollbackErrors.push(rollbackError);
				}
			}
			if (rollbackErrors.length > 0) {
				throw new AggregateError(rollbackErrors, 'Global exposure failed and rollback also failed.', {
					cause: error,
				});
			}
			throw error;
		}

		const handle: ExposureHandle = { target, active: true, entries: [] };
		const states = pageStates.get(target) ?? new Map<string, ExposureEntry[]>();
		pageStates.set(target, states);
		for (const item of planned) {
			const entry: ExposureEntry = { name: item.name, previous: item.previous, active: true };
			const stack = states.get(item.name) ?? [];
			stack.push(entry);
			states.set(item.name, stack);
			handle.entries.push(entry);
		}
		this._handles.add(handle);

		return () => this._restoreHandle(handle);
	}

	/** Restore every active exposure. Previously returned handles then become no-ops. */
	public restoreAll(): void {
		const errors: unknown[] = [];
		for (const handle of [...this._handles].reverse()) {
			try {
				this._restoreHandle(handle);
			} catch (error) {
				errors.push(error);
			}
		}
		if (errors.length > 0) throw new AggregateError(errors, 'One or more exposed globals failed to restore.');
	}

	private _restoreHandle(handle: ExposureHandle): void {
		if (!handle.active) return;
		handle.active = false;
		this._handles.delete(handle);
		for (const entry of handle.entries) entry.active = false;

		const { target } = handle;

		const errors: unknown[] = [];
		for (const entry of [...handle.entries].reverse()) {
			this._restoreInactive(entry.name, target, errors);
		}
		if (errors.length > 0) throw new AggregateError(errors, 'One or more exposed globals failed to restore.');
	}

	private _restoreInactive(name: string, target: Record<string, unknown>, errors: unknown[]): void {
		const states = pageStates.get(target);
		if (!states) return;
		const stack = states.get(name);
		if (!stack) return;

		while (stack.length > 0 && !stack[stack.length - 1]!.active) {
			const entry = stack.pop()!;
			try {
				restoreDescriptor(target, name, entry.previous);
			} catch (error) {
				errors.push(error);
			}
		}
		if (stack.length === 0) states.delete(name);
	}
}
