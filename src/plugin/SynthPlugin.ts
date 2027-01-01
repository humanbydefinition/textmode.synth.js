import type { TextmodePlugin, TextmodePluginContext, TextmodeLayer, Textmodifier } from 'textmode.js';
import packageMetadata from '../../package.json' with { type: 'json' };

import {
	extendLayerSynth,
	extendLayerBpm,
	extendLayerClearSynth,
	extendTextmodifierBpm,
	extendTextmodifierSeed,
	extendTextmodifierSynth,
} from '../extensions';
import { ShaderManager, synthDispose, synthRender } from '../lifecycle';
import { clearSynthState } from '../extensions/textmodifier';

/**
 * Install the synth plugin on a textmode.js sketch.
 *
 * Adds procedural synthesis to {@link TextmodeLayer} instances through the
 * native textmode.js plugin system. Layer extensions (`synth`, `clearSynth`,
 * `bpm`) and Textmodifier extensions (`synth`, `bpm`, `seed`) are registered
 * via {@link TextmodePluginContext.defineExtension}, so the host owns their
 * cleanup when the plugin is removed.
 *
 * @category Core workflow
 */
export const SynthPlugin: TextmodePlugin = {
	name: packageMetadata.name,

	install(textmodifier: Textmodifier, api: TextmodePluginContext): () => void {
		const shaderManager = new ShaderManager();

		try {
			extendTextmodifierBpm(api);
			extendTextmodifierSeed(api);
			extendTextmodifierSynth(api);
			extendLayerSynth(api);
			extendLayerBpm(api);
			extendLayerClearSynth(api);

			api.on('preSetup', async () => {
				await shaderManager.initialize(textmodifier);
			});

			api.on('layerPreRender', (layer: TextmodeLayer) =>
				synthRender(layer, textmodifier, shaderManager.getShader())
			);
			api.on('layerDisposed', synthDispose);
		} catch (error) {
			shaderManager.dispose();
			throw error;
		}

		return () => {
			clearSynthState(textmodifier);
			shaderManager.dispose();
		};
	},
};
