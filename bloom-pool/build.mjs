// Bundles src/ + three.js + fonts into one offline file: dist/bloom-pool.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: 'es2020', write: false, legalComments: 'inline' })).outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const font = p => readFileSync(`node_modules/@fontsource/${p}`).toString('base64');
const html = readFileSync('src/index.html', 'utf8')
  .replace('%GILDA%', () => font('gilda-display/files/gilda-display-latin-400-normal.woff2'))
  .replace('%FIGTREE%', () => font('figtree/files/figtree-latin-500-normal.woff2'))
  .replace('%SCRIPT%', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/bloom-pool.html', html);
console.log('dist/bloom-pool.html', (html.length / 1024).toFixed(0) + ' KB');
