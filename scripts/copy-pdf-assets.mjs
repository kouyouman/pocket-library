import { cp, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const root = path.dirname(require.resolve('pdfjs-dist/package.json'));
await mkdir('dist/pdfjs', { recursive: true });
for (const name of ['cmaps', 'standard_fonts']) await cp(path.join(root, name), path.join('dist/pdfjs', name), { recursive: true });
await cp(path.join(root, 'LICENSE'), 'dist/pdfjs/LICENSE');
console.log('PDF.js character maps, standard fonts and license copied.');
