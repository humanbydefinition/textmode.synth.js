import { defineDocs } from '@textmode/docs';

export default defineDocs({
	typedoc: {
		externalSymbolLinkMappings: {
			'textmode.js': {
				TextmodeLayer: 'https://code.textmode.art/api/textmode.js/namespaces/layering/classes/TextmodeLayer',
				'TextmodePluginContext.defineExtension':
					'https://code.textmode.art/api/textmode.js/namespaces/plugins/interfaces/TextmodePluginContext#defineextension',
			},
		},
		categoryOrder: [
			'Core workflow',
			'Sources & sampling',
			'Position & repetition',
			'Coordinate effects',
			'Color channels',
			'Tone & thresholds',
			'Combining sources',
			'Coordinate modulation',
			'Output channels',
			'Chain utilities',
			'Parameter modulation',
			'Custom transforms',
			'Global helpers',
			'Live coding errors',
			'*',
		],
	},
});
