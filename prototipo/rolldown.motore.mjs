export default {
  input: 'prototipo/sorgente/motore.ts',
  output: { file: 'prototipo/sorgente/.gen/motore.js', format: 'iife', minify: true },
  moduleTypes: { '.webp': 'dataurl', '.woff2': 'dataurl' },
  platform: 'browser',
};
