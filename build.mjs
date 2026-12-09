// Build: node build.mjs   (needs esbuild – `npm install`)
// Outputs dist/mrcfg.min.js + dist/mrcfg.min.css. three.js stays external (loaded from jsDelivr).
// THREE_URL can point elsewhere for local testing.
import { build } from 'esbuild';
const THREE_URL = process.env.THREE_URL || 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';
const OUT = process.env.OUT || 'dist';
await build({
  entryPoints: ['src/engine/index.js'], bundle: true, minify: true, format: 'esm', target: 'es2020',
  outfile: `${OUT}/mrcfg.min.js`, legalComments: 'none',
  plugins: [{ name: 'three-external', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: THREE_URL, external: true })); } }]
});
await build({
  entryPoints: ['src/planner/index.js'], bundle: true, minify: true, format: 'esm', target: 'es2020',
  outfile: `${OUT}/planner.min.js`, legalComments: 'none',
  plugins: [{ name: 'three-external', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: THREE_URL, external: true })); } }]
});
await build({ entryPoints: ['src/planner/planner.css'], bundle: true, minify: true, outfile: `${OUT}/planner.min.css` });
await build({ entryPoints: ['src/engine/mrcfg.css'], bundle: true, minify: true, outfile: `${OUT}/mrcfg.min.css` });

// Obfuscate the JS bundles so the algorithm is hard to read in the browser. Set OBFUSCATE=0 to skip (faster local builds).
// The three.js import line must stay intact (it is an external ESM import), so we protect it and restore it after.
if (process.env.OBFUSCATE !== '0') {
  const { readFile, writeFile } = await import('node:fs/promises');
  const JO = (await import('javascript-obfuscator')).default;
  for (const name of ['planner.min.js']) {   /* only the planner holds the algorithm; the engine stays plain and light */
    const file = `${OUT}/${name}`;
    let code;
    try { code = await readFile(file, 'utf8'); } catch { continue; }
    await writeFile(file.replace('.min.js', '.plain.min.js'), code);   /* the plain build stays next to it, to go back by changing one file name */
    const imports = [];
    code = code.replace(/^\s*import[^;]*?;/gm, m => { imports.push(m); return `/*__IMP${imports.length - 1}__*/`; });
    const res = JO.obfuscate(code, {
      compact: true, target: 'browser',
      stringArray: true, stringArrayThreshold: 0.8, stringArrayEncoding: ['base64'], stringArrayRotate: true, stringArrayShuffle: true,
      splitStrings: true, splitStringsChunkLength: 10,
      identifierNamesGenerator: 'mangled', numbersToExpressions: true,
      simplify: true, transformObjectKeys: false, selfDefending: false,
    });
    let out = res.getObfuscatedCode().replace(/\/\*__IMP(\d+)__\*\//g, (_, i) => imports[+i]);
    if (!out.trimStart().startsWith('import')) out = imports.join('') + out;   // keep ESM imports hoisted to the top
    await writeFile(file, out);
  }
  console.log('obfuscated', OUT);
}
console.log('built', OUT);
