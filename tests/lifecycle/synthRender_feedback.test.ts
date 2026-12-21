import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { synthRender } from '../../src/lifecycle/synthRender.js';
import { ShaderManager } from '../../src/lifecycle/ShaderManager.js';
import type { TextmodeLayer } from 'textmode.js';
import type { Textmodifier, TextmodeFramebuffer } from 'textmode.js';
import type { LayerSynthState } from '../../src/core/types.js';
import { SynthSource } from '../../src/core/SynthSource.js';
import { setLayerSynthState } from '../../src/lifecycle/layerState.js';

const createMockFramebuffer = (): TextmodeFramebuffer =>
	({
		dispose: vi.fn(),
		textures: ['texA', 'texB', 'texC'],
		begin: vi.fn(),
		end: vi.fn(),
	}) as unknown as TextmodeFramebuffer;

const createMockTextmodifier = () =>
	({
		createFramebuffer: vi.fn(() => createMockFramebuffer()),
		createMaterialShader: vi.fn(() => Promise.resolve({ dispose: vi.fn(), id: 'shader_default' })),
		setUniform: vi.fn(),
		clear: vi.fn(),
		shader: vi.fn(),
		rect: vi.fn(),
		resetShader: vi.fn(),
		secs: 10,
		frameCount: 100,
	}) as unknown as Textmodifier;

const createMockLayer = (cols = 10, rows = 10): TextmodeLayer =>
	({
		grid: { cols, rows, width: cols * 10, height: rows * 10 },
		drawFramebuffer: {
			begin: vi.fn(),
			end: vi.fn(),
			textures: [],
		},
		font: { characters: [] },
	}) as unknown as TextmodeLayer;

describe('synthRender Feedback Optimization', () => {
	let layer: TextmodeLayer;
	let textmodifier: Textmodifier;
	let state: Partial<LayerSynthState>;
	let shaderManager: ShaderManager;

	beforeEach(() => {
		shaderManager = new ShaderManager();
		textmodifier = createMockTextmodifier();
		layer = createMockLayer();
		state = {
			source: new SynthSource(),
			needsCompile: true,
			dynamicValues: new Map(),
			characterResolver: {
				resolve: () => [],
				invalidate: () => {},
			} as any,
			pingPongIndex: 0,
		};
		setLayerSynthState(layer, state as LayerSynthState);
	});

	afterEach(() => {
		shaderManager.dispose();
	});

	it('should use global copy shader for the second pass when initialized', async () => {
		// Arrange
		const mainShader = { id: 'main_shader', dispose: vi.fn() };
		const copyShader = { id: 'copy_shader', dispose: vi.fn() };

		state.compiled = {
			fragmentSource: 'void main() {}',
			uniforms: new Map(),
			dynamicUpdaters: new Map(),
			usesCharColorFeedback: true,
		} as any;
		state.shader = mainShader as any;
		state.needsCompile = false;
		state.pingPongBuffers = [createMockFramebuffer(), createMockFramebuffer()];
		state.pingPongDimensions = { cols: 10, rows: 10 };

		// Initialize copy shader manager
		vi.mocked(textmodifier.createMaterialShader).mockResolvedValueOnce(copyShader as any);
		await shaderManager.initialize(textmodifier);

		// Act: Render
		synthRender(layer, textmodifier, shaderManager.getShader());

		// Assert: Copy shader is used for the draw framebuffer pass
		const shaderCalls = vi.mocked(textmodifier.shader).mock.calls;
		expect(shaderCalls.length).toBe(2); // write buffer + draw buffer
		expect((shaderCalls[0][0] as any).id).toBe('main_shader'); // write buffer
		expect((shaderCalls[1][0] as any).id).toBe('copy_shader'); // draw buffer

		// Verify copy shader uniforms were set
		expect(textmodifier.setUniform).toHaveBeenCalledWith('u_charTex', 'texA');
		expect(textmodifier.setUniform).toHaveBeenCalledWith('u_charColorTex', 'texB');
		expect(textmodifier.setUniform).toHaveBeenCalledWith('u_cellColorTex', 'texC');
	});

	it('should fallback to main shader when copy shader is not initialized', async () => {
		// Arrange - don't initialize copy shader manager
		const mainShader = { id: 'main_shader', dispose: vi.fn() };

		state.compiled = {
			fragmentSource: 'void main() {}',
			uniforms: new Map(),
			dynamicUpdaters: new Map(),
			usesCharColorFeedback: true,
		} as any;
		state.shader = mainShader as any;
		state.needsCompile = false;
		state.pingPongBuffers = [createMockFramebuffer(), createMockFramebuffer()];
		state.pingPongDimensions = { cols: 10, rows: 10 };

		// Act: Render without initialized copy shader
		synthRender(layer, textmodifier);

		// Assert: Main shader used for both passes (fallback behavior)
		const shaderCalls = vi.mocked(textmodifier.shader).mock.calls;
		expect(shaderCalls.length).toBe(2);
		expect((shaderCalls[0][0] as any).id).toBe('main_shader');
		expect((shaderCalls[1][0] as any).id).toBe('main_shader');
	});

	it('ends both feedback passes and restores shader state when the copy pass throws', () => {
		const mainShader = { id: 'main_shader', dispose: vi.fn() };
		const drawFramebuffer = layer.drawFramebuffer as TextmodeFramebuffer;
		state.compiled = {
			fragmentSource: 'void main() {}',
			uniforms: new Map(),
			dynamicUpdaters: new Map(),
			usesCharColorFeedback: true,
		} as any;
		state.shader = mainShader as any;
		state.needsCompile = false;
		state.pingPongBuffers = [createMockFramebuffer(), createMockFramebuffer()];
		state.pingPongDimensions = { cols: 10, rows: 10 };

		let setUniformCall = 0;
		vi.mocked(textmodifier.setUniform).mockImplementation(() => {
			setUniformCall += 1;
			if (setUniformCall === 5) throw new Error('copy uniform failed');
		});

		expect(() => synthRender(layer, textmodifier, { id: 'copy_shader', dispose: vi.fn() } as any)).toThrow(
			'copy uniform failed'
		);
		expect(state.pingPongBuffers?.[1].end).toHaveBeenCalledOnce();
		expect(drawFramebuffer.end).toHaveBeenCalledOnce();
		expect(textmodifier.resetShader).toHaveBeenCalledOnce();
	});

	it('should compile copy shader only once via manager', async () => {
		// Arrange
		const copyShader = { id: 'copy_shader', dispose: vi.fn() };
		vi.mocked(textmodifier.createMaterialShader).mockResolvedValue(copyShader as any);

		// Act: Initialize multiple times
		await shaderManager.initialize(textmodifier);
		await shaderManager.initialize(textmodifier);
		await shaderManager.initialize(textmodifier);

		// Assert: Only compiled once
		expect(textmodifier.createMaterialShader).toHaveBeenCalledTimes(1);
		expect(shaderManager.isReady()).toBe(true);
		expect(shaderManager.getShader()).toBe(copyShader);
	});

	it('should properly dispose the manager', async () => {
		// Arrange
		const copyShader = { id: 'copy_shader', dispose: vi.fn() };
		vi.mocked(textmodifier.createMaterialShader).mockResolvedValue(copyShader as any);

		await shaderManager.initialize(textmodifier);
		expect(shaderManager.isReady()).toBe(true);

		// Act: Dispose
		shaderManager.dispose();

		// Assert: Shader disposed and manager reset
		expect(copyShader.dispose).toHaveBeenCalled();
		expect(shaderManager.isReady()).toBe(false);
		expect(shaderManager.getShader()).toBeNull();
	});
});
