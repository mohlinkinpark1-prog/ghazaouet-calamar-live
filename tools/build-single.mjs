/* Génère ghazaouet-calamar-live.html — version mono-fichier (CSS/JS/icône inline). */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = p => readFileSync(join(root, p), 'utf8');
const icon = 'data:image/svg+xml;utf8,' + encodeURIComponent(read('assets/icon.svg'))
  .replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');

let html = read('index.html');
html = html.replace(/<link rel="stylesheet" href="assets\/vendor\/leaflet\/leaflet\.css">/, () => `<style>\n${read('assets/vendor/leaflet/leaflet.css')}\n</style>`);
html = html.replace(/<script src="assets\/vendor\/leaflet\/leaflet\.js"><\/script>/, () => `<script>\n${read('assets/vendor/leaflet/leaflet.js')}\n</script>`);
html = html.replace(/<link rel="stylesheet" href="assets\/css\/style\.css[^"]*">/, () => `<style>\n${read('assets/css/style.css')}\n</style>`);
for (const f of ['engine', 'astro', 'app']) {
  html = html.replace(new RegExp(`<script src="assets/js/${f}\\.js[^"]*"></script>`), () => `<script>\n${read(`assets/js/${f}.js`)}\n</script>`);
}
html = html.replaceAll('src="assets/icon.svg"', () => `src="${icon}"`);
html = html.replace('<link rel="icon" href="assets/icon.svg" type="image/svg+xml">', () => `<link rel="icon" href="${icon}" type="image/svg+xml">`);
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
if (/assets\/(css|js)\//.test(html)) throw new Error('Ressource non inlinée');
const out = join(root, 'ghazaouet-calamar-live.html');
writeFileSync(out, html);
console.log('Écrit :', out, '—', Math.round(html.length / 1024), 'Ko');
