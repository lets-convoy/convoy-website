import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const vite = { name: 'vite-bits', setup(b) {
  // Fire Pro is written for Vite: shaders are imported as text...
  b.onResolve({ filter: /\?raw$/ }, a => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)), namespace: 'raw' }));
  b.onLoad({ filter: /.*/, namespace: 'raw' }, a => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text' }));
  // ...and one file gathers several of them with import.meta.glob.
  b.onLoad({ filter: /ShaderSources\.ts$/ }, a => {
    let code = fs.readFileSync(a.path, 'utf8');
    const names = fs.readdirSync(path.join(path.dirname(a.path), 'shaders')).filter(n => /^fluid-.*\.wgsl$/.test(n));
    const table = names.map((n, i) => `import part${i} from './shaders/${n}?raw';`).join('\n') +
      `\nconst modules: Record<string, string> = {${names.map((n, i) => `'./shaders/${n}': part${i}`).join(', ')}};`;
    const changed = code.replace(/const modules = import\.meta\.glob[\s\S]*?\}\);/, () => table);
    if (changed === code) throw new Error('ShaderSources.ts has changed: update build.mjs');
    return { contents: changed, loader: 'ts' };
  });
  // One copy of Three.js, however it's asked for.
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.resolve('node_modules/three/build/three.webgpu.js') }));
} };

await esbuild.build({
  entryPoints: ['entry.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', plugins: [vite], legalComments: 'none',
  outfile: path.join(process.argv[2], 'three-fire.min.js'),
  banner: { js: '/*! three.js (c) three.js authors, and threejs-fire-pro (c) 2026 Daniel Greenheck. MIT: see LICENSES.txt beside this file. */' },
});
