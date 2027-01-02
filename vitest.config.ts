import path from 'path';

import { defineTextmodeProject } from '@textmode/build';

export default defineTextmodeProject({
	projects: [
		{
			test: {
				name: 'unit',
				include: ['tests/{api,compiler,core,extensions,runtime,transforms,utils}/**/*.test.ts'],
			},
		},
		{
			test: {
				name: 'integration',
				include: ['tests/{lifecycle,plugin}/**/*.test.ts'],
			},
		},
	],
	alias: {
		'textmode.synth.js': path.resolve(import.meta.dirname, 'src/index.ts'),
	},
});
