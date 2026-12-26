import { defineConfig, type Plugin } from 'vite';
import { build } from 'esbuild';
import { resolve } from 'node:path';

const root = import.meta.dirname, app = resolve(root, 'vendor/discobot');
// Discobot's sound engine runs on the browser's audio thread, whose code must be one file of its own.
const audioWorklet = (): Plugin => ({
  name: 'discobot-audio-worklet',
  buildStart: async () => { await build({ entryPoints: [resolve(app, 'ui/src/audio/worklet.ts')], outfile: resolve(root, 'public/audio-worklet.js'), bundle: true, format: 'iife', target: 'es2020', minify: true, logLevel: 'warning' }); },
});
export default defineConfig({
  base: '/discobot-sixteen/',
  plugins: [audioWorklet()],
  resolve: { alias: { '@discobot/engine': resolve(app, 'engine/src/index.ts'), '@app': resolve(app, 'ui/src') } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 3200 },
});
