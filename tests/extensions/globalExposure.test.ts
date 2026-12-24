import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import type { TransformDefinition } from '../../src/transforms/TransformDefinition.js';

type SynthApi = typeof import('../../src/index.js');

let synthApi: SynthApi | undefined;

async function loadSynthApi(): Promise<SynthApi> {
	synthApi ??= await import('../../src/index.js');
	return synthApi;
}

async function loadSetFunction(): Promise<SynthApi['setFunction']> {
	await loadSynthApi();
	const { setFunction } = await import('../../src/extensions/public.js');
	return setFunction;
}

const STRIPES: TransformDefinition = {
	name: 'stripes',
	type: 'src',
	inputs: [{ name: 'frequency', type: 'float', default: 8 }],
	glsl: 'return vec4(vec3(_st.x * frequency), 1.0);',
};

const SYNTH_GLOBAL_NAMES = [
	'SynthPlugin',
	'SynthSource',
	'cellColor',
	'char',
	'charColor',
	'gradient',
	'moire',
	'noise',
	'osc',
	'paint',
	'plasma',
	'shape',
	'solid',
	'src',
	'voronoi',
	'setGlobalErrorCallback',
	'setFunction',
	'EASING_FUNCTIONS',
];

function snapshotSynthGlobals(): Map<string, PropertyDescriptor | undefined> {
	return new Map(SYNTH_GLOBAL_NAMES.map((name) => [name, Object.getOwnPropertyDescriptor(window, name)]));
}

describe('global exposure', () => {
	const disposed: Array<() => void> = [];
	let globalSnapshot: Map<string, PropertyDescriptor | undefined>;

	beforeEach(() => {
		globalSnapshot = snapshotSynthGlobals();
	});

	afterEach(() => {
		synthApi?.restoreSynthGlobals();
		for (const dispose of disposed.splice(0)) {
			dispose();
		}
		for (const [name, descriptor] of globalSnapshot) {
			if (descriptor) Object.defineProperty(window, name, descriptor);
			else delete (window as unknown as Record<string, unknown>)[name];
		}
	});

	const global = (): Record<string, unknown> =>
		typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : {};

	it('does not overwrite a preexisting page global during the first package import', async () => {
		const target = window as unknown as Record<string, unknown>;
		const previousNoise = () => 'page noise';
		const previousDescriptor: PropertyDescriptor = {
			value: previousNoise,
			writable: false,
			configurable: true,
			enumerable: false,
		};
		Object.defineProperty(target, 'noise', previousDescriptor);

		const synth = await loadSynthApi();

		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousDescriptor);

		const restore = synth.exposeSynthGlobals();
		expect(typeof target['noise']).toBe('function');
		expect(typeof target['osc']).toBe('function');
		restore();
		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousDescriptor);
	});

	it('exposes a src definition on window by default in browser environments', async () => {
		const setFunction = await loadSetFunction();
		expect(global()['stripes']).toBeUndefined();
		const registration = setFunction(STRIPES);
		disposed.push(() => registration.dispose());

		expect(typeof global()['stripes']).toBe('function');
	});

	it('does not expose when exposeGlobal is false', async () => {
		const setFunction = await loadSetFunction();
		const registration = setFunction(STRIPES, { exposeGlobal: false });
		disposed.push(() => registration.dispose());

		expect(global()['stripes']).toBeUndefined();
	});

	it('does not create globals for non-src transforms', async () => {
		const setFunction = await loadSetFunction();
		const colorDef: TransformDefinition = {
			name: 'myTint',
			type: 'color',
			inputs: [],
			glsl: 'return _c0;',
		};
		const registration = setFunction(colorDef);
		disposed.push(() => registration.dispose());

		expect(global()['myTint']).toBeUndefined();
	});

	it('dispose restores the previous global property descriptor', async () => {
		const setFunction = await loadSetFunction();
		const previous = () => 'previous';
		(window as unknown as Record<string, unknown>)['stripes'] = previous;

		const registration = setFunction(STRIPES);
		expect(global()['stripes']).not.toBe(previous);

		registration.dispose();
		expect(global()['stripes']).toBe(previous);
		delete (window as unknown as Record<string, unknown>)['stripes'];
	});

	it('dispose removes a global that did not exist before', async () => {
		const setFunction = await loadSetFunction();
		delete (window as unknown as Record<string, unknown>)['stripes'];

		const registration = setFunction(STRIPES);
		expect(global()['stripes']).toBeDefined();

		registration.dispose();
		expect(global()['stripes']).toBeUndefined();
	});

	it('preflights a non-configurable global before changing any page property', async () => {
		const synth = await loadSynthApi();
		const snapshot = snapshotSynthGlobals();
		const target = window as unknown as Record<string, unknown>;
		const originalGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
		const getDescriptor = vi.spyOn(Object, 'getOwnPropertyDescriptor').mockImplementation((object, key) => {
			if (object === target && key === 'osc') {
				return { value: 'page osc', configurable: false, enumerable: true, writable: true };
			}
			return originalGetOwnPropertyDescriptor(object, key);
		});

		try {
			expect(() => synth.exposeSynthGlobals()).toThrow('not configurable');
		} finally {
			getDescriptor.mockRestore();
		}

		for (const name of SYNTH_GLOBAL_NAMES) {
			expect(Object.getOwnPropertyDescriptor(target, name), name).toEqual(snapshot.get(name));
		}
	});

	it('rolls back earlier writes when an exposure write fails midway', async () => {
		const synth = await loadSynthApi();
		const snapshot = snapshotSynthGlobals();
		const target = window as unknown as Record<string, unknown>;
		const previousNoise = () => 'page noise';
		const previousNoiseDescriptor: PropertyDescriptor = {
			get: () => previousNoise,
			configurable: true,
			enumerable: false,
		};
		Object.defineProperty(target, 'noise', previousNoiseDescriptor);
		const originalDefineProperty = Object.defineProperty;
		const defineProperty = vi.spyOn(Object, 'defineProperty').mockImplementation((object, key, descriptor) => {
			if (object === target && key === 'osc' && descriptor.value !== undefined) {
				throw new Error('injected global write failure');
			}
			return originalDefineProperty(object, key, descriptor);
		});

		try {
			expect(() => synth.exposeSynthGlobals()).toThrow('injected global write failure');
			expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousNoiseDescriptor);
			for (const name of SYNTH_GLOBAL_NAMES.filter((globalName) => globalName !== 'noise')) {
				expect(Object.getOwnPropertyDescriptor(target, name), name).toEqual(snapshot.get(name));
			}
		} finally {
			defineProperty.mockRestore();
		}
	});

	it('keeps an overlapping exposure active when a newer handle is restored twice', async () => {
		const synth = await loadSynthApi();
		const target = window as unknown as Record<string, unknown>;
		const previousNoise = () => 'page noise';
		const previousDescriptor: PropertyDescriptor = {
			value: previousNoise,
			writable: false,
			configurable: true,
			enumerable: false,
		};
		Object.defineProperty(target, 'noise', previousDescriptor);

		const restoreFirstHost = synth.exposeSynthGlobals();
		const firstExposure = Object.getOwnPropertyDescriptor(target, 'noise');
		const restoreSecondHost = synth.exposeSynthGlobals();
		restoreSecondHost();
		restoreSecondHost();

		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(firstExposure);
		restoreFirstHost();
		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousDescriptor);
	});

	it('defers outer-handle restoration until the inner handle restores', async () => {
		const synth = await loadSynthApi();
		const target = window as unknown as Record<string, unknown>;
		const previousNoise = () => 'page noise';
		const previousDescriptor: PropertyDescriptor = {
			value: previousNoise,
			writable: true,
			configurable: true,
			enumerable: false,
		};
		Object.defineProperty(target, 'noise', previousDescriptor);

		const restoreOuter = synth.exposeSynthGlobals();
		const outerExposure = Object.getOwnPropertyDescriptor(target, 'noise');
		const restoreInner = synth.exposeSynthGlobals();
		restoreOuter();

		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(outerExposure);
		restoreInner();
		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousDescriptor);
	});

	it('manual restore invalidates all handles and restores exact property descriptors', async () => {
		const synth = await loadSynthApi();
		const target = window as unknown as Record<string, unknown>;
		const previousNoise = () => 'page noise';
		const previousDescriptor: PropertyDescriptor = {
			get: () => previousNoise,
			configurable: true,
			enumerable: false,
		};
		Object.defineProperty(target, 'noise', previousDescriptor);

		const restoreFirst = synth.exposeSynthGlobals();
		const restoreSecond = synth.exposeSynthGlobals();
		synth.restoreSynthGlobals();
		const descriptorAfterManualRestore = Object.getOwnPropertyDescriptor(target, 'noise');
		restoreSecond();
		restoreFirst();
		restoreSecond();

		expect(descriptorAfterManualRestore).toEqual(previousDescriptor);
		expect(Object.getOwnPropertyDescriptor(target, 'noise')).toEqual(previousDescriptor);
	});

	it('replacement shadows and restores globals in LIFO order', async () => {
		const setFunction = await loadSetFunction();
		const a = setFunction(STRIPES);
		disposed.push(() => a.dispose());
		const fnA = global()['stripes'];

		const b = setFunction({ ...STRIPES, name: 'stripes' });
		disposed.push(() => b.dispose());
		const fnB = global()['stripes'];
		expect(fnB).not.toBe(fnA);

		b.dispose();
		expect(global()['stripes']).toBe(fnA);
	});

	it('skips disposed predecessors on the prototype and the page', async () => {
		const synth = await loadSynthApi();
		const proto = synth.SynthSource.prototype;
		const prior = Object.getOwnPropertyDescriptor(proto, 'stripes');
		const page = Object.getOwnPropertyDescriptor(window, 'stripes');
		const a = synth.setFunction(STRIPES);
		const b = synth.setFunction(STRIPES);
		disposed.push(a.dispose, b.dispose);
		a.dispose();
		expect(global().stripes).toBe(b.sources.stripes);
		b.dispose();
		expect(Object.getOwnPropertyDescriptor(proto, 'stripes')).toEqual(prior);
		expect(Object.getOwnPropertyDescriptor(window, 'stripes')).toEqual(page);
	});

	it('unwinds the entire batch if a dynamic source global is locked', async () => {
		const synth = await loadSynthApi();
		const proto = synth.SynthSource.prototype;
		const original = Object.getOwnPropertyDescriptor;
		const spy = vi.spyOn(Object, 'getOwnPropertyDescriptor').mockImplementation((object, key) => {
			if (object === window && key === 'lockedProbe') return { value: 42, configurable: false };
			return original(object, key);
		});
		try {
			expect(() => synth.setFunction([STRIPES, { ...STRIPES, name: 'lockedProbe' }])).toThrow('not configurable');
			expect(proto).not.toHaveProperty('lockedProbe');
			expect(proto).not.toHaveProperty('stripes');
			expect(global()).not.toHaveProperty('stripes');
		} finally {
			spy.mockRestore();
		}
	});

	it('keeps dynamic ownership when the namespace is restored first', async () => {
		const synth = await loadSynthApi();
		const page = Object.getOwnPropertyDescriptor(window, 'noise');
		const restore = synth.exposeSynthGlobals();
		const registration = synth.setFunction({ ...STRIPES, name: 'noise' });
		disposed.push(registration.dispose);
		restore();
		expect(window.noise).toBe(registration.sources.noise);
		registration.dispose();
		expect(Object.getOwnPropertyDescriptor(window, 'noise')).toEqual(page);
	});
});
