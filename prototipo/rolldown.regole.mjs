export default {
  input: 'prototipo/sorgente/regole.tsx',
  output: { file: 'prototipo/sorgente/.gen/regole.mjs', format: 'esm' },
  platform: 'node',
  external: [/^node:/],
  moduleTypes: { '.webp': 'dataurl', '.woff2': 'dataurl' },
};
