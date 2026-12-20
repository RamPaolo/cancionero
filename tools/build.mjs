// Construye la app instalable (PWA) en dist/: un solo programa (app.js), estilos, fuentes, imágenes,
// canciones (cancionero.json) y el service worker con la lista de archivos para funcionar sin internet.
// Uso: node tools/build.mjs [--dev] [--entregar]
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execSync } from 'child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const DEV = process.argv.includes('--dev');
const ENTREGAR = process.argv.includes('--entregar');
const now = new Date();
const BUILD = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
const peru = new Date(now.getTime() - 5 * 3600e3);
const APPV = peru.toISOString().slice(0, 16).replace('T', ' ');

// el oído de la voz ya empaquetado (tools/oido/empacar.mjs). Si no está aquí, se toma de lo publicado.
const OVER = /export const VER = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/oido/descarga.js'), 'utf8'))[1], PACK = path.join(ROOT, '.cache/oido', OVER);
if (!fs.existsSync(path.join(PACK, 'indice.json'))) {
  const base = `https://raw.githubusercontent.com/RamPaolo/cancionero/main/oido/${OVER}/`;
  fs.mkdirSync(PACK, { recursive: true });
  const ix = execSync(`curl -fsSL ${base}indice.json`).toString();
  for (const p of JSON.parse(ix).piezas) execSync(`curl -fsSL -o ${path.join(PACK, p.f)} ${base}${p.f}`);
  fs.writeFileSync(path.join(PACK, 'indice.json'), ix);
}
const OIDO_MB = Math.round(JSON.parse(fs.readFileSync(path.join(PACK, 'indice.json'), 'utf8')).total / 1048576);

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// 1) programa
const res = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/main.jsx')],
  bundle: true, splitting: true, format: 'esm', outdir: path.join(DIST, 'js'),
  entryNames: 'app-[hash]', chunkNames: 'parte-[hash]',
  minify: !DEV, sourcemap: DEV ? 'inline' : false, target: ['chrome90', 'safari14', 'firefox90'],
  jsx: 'automatic', jsxImportSource: 'preact', metafile: true,
  define: { __APPV__: JSON.stringify(APPV), __BUILD__: JSON.stringify(BUILD), __DEV__: String(DEV), __OIDO_MB__: String(OIDO_MB) },
  loader: { '.svg': 'text' }, legalComments: 'none', logLevel: 'warning',
});
const entry = Object.keys(res.metafile.outputs).find((f) => (res.metafile.outputs[f].entryPoint || '').endsWith('src/main.jsx'));
const entryRel = path.relative(DIST, path.join(ROOT, entry)).split(path.sep).join('/');

// 2) estilos (un solo archivo con hash)
const cssParts = ['tokens.css', 'base.css', 'components.css', 'screens.css', 'song.css', 'paper.css', 'instruments.css', 'print.css']
  .map((f) => fs.readFileSync(path.join(ROOT, 'src/styles', f), 'utf8'));
const FONTS = [
  ['Nunito', 'normal', 400, '@fontsource/nunito/files/nunito-latin-400-normal.woff2'],
  ['Nunito', 'normal', 600, '@fontsource/nunito/files/nunito-latin-600-normal.woff2'],
  ['Nunito', 'normal', 700, '@fontsource/nunito/files/nunito-latin-700-normal.woff2'],
  ['Nunito', 'normal', 800, '@fontsource/nunito/files/nunito-latin-800-normal.woff2'],
  ['Nunito', 'italic', 600, '@fontsource/nunito/files/nunito-latin-600-italic.woff2'],
  ['Barlow Condensed', 'normal', 600, '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2'],
  ['Barlow Condensed', 'normal', 700, '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'],
  ['Fredoka', 'normal', 500, '@fontsource/fredoka/files/fredoka-latin-500-normal.woff2'],
  ['Fredoka', 'normal', 600, '@fontsource/fredoka/files/fredoka-latin-600-normal.woff2'],
  // la letra de su cancionero en PDF (hoja de letras, v6)
  ['Balsamiq Sans', 'normal', 400, '@fontsource/balsamiq-sans/files/balsamiq-sans-latin-400-normal.woff2'],
  ['Balsamiq Sans', 'normal', 700, '@fontsource/balsamiq-sans/files/balsamiq-sans-latin-700-normal.woff2'],
  ['Balsamiq Sans', 'italic', 700, '@fontsource/balsamiq-sans/files/balsamiq-sans-latin-700-italic.woff2'],
];
fs.mkdirSync(path.join(DIST, 'fuentes'));
let fontCss = '';
for (const [fam, st, w, file] of FONTS) {
  const name = path.basename(file);
  fs.copyFileSync(path.join(ROOT, 'node_modules', file), path.join(DIST, 'fuentes', name));
  fontCss += `@font-face{font-family:'${fam}';font-style:${st};font-weight:${w};font-display:swap;src:url('../fuentes/${name}') format('woff2')}\n`;
}
const css = fontCss + cssParts.join('\n');
const cssOut = await esbuild.transform(css, { loader: 'css', minify: !DEV });
const cssHash = crypto.createHash('sha1').update(cssOut.code).digest('hex').slice(0, 10);
fs.mkdirSync(path.join(DIST, 'css'));
fs.writeFileSync(path.join(DIST, `css/app-${cssHash}.css`), cssOut.code);

// 3) imágenes, íconos y archivos fijos
const copyDir = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const s = path.join(from, f), d = path.join(to, f);
    if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
};
copyDir(path.join(ROOT, 'src/public'), DIST);
// licencias de las fuentes y bibliotecas
fs.writeFileSync(path.join(DIST, 'LICENCIAS.txt'), fs.readFileSync(path.join(ROOT, 'src/LICENCIAS.txt'), 'utf8'));

// 3b) el oído: el hilo que escucha (va con el programa: con los acordes funciona sin descargar nada) y, en piezas, el
//     motor y el modelo de la voz (no van en la lista del service worker: se bajan solo si la persona lo activa)
await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/oido/worker.js')], bundle: true, format: 'iife', outfile: path.join(DIST, 'oido-hilo.js'),
  minify: !DEV, target: ['chrome90', 'safari15', 'firefox90'], legalComments: 'none', logLevel: 'warning', logOverride: { 'empty-import-meta': 'silent' },
});
fs.mkdirSync(path.join(DIST, 'oido'), { recursive: true });
copyDir(PACK, path.join(DIST, 'oido', OVER));

// 4) canciones: el cancionero oficial (los equipos lo ponen al día solos cuando hay una versión nueva)
const book = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/canciones.json'), 'utf8'));
fs.writeFileSync(path.join(DIST, 'cancionero.json'), JSON.stringify(book));
// 4b) la versión anterior del cancionero (tal como estaba), en «anterior/», por si hace falta
if (fs.existsSync(path.join(ROOT, 'anterior'))) copyDir(path.join(ROOT, 'anterior'), path.join(DIST, 'anterior'));

// 5) página
const tpl = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
const html = tpl.replaceAll('%APPV%', APPV).replaceAll('%BUILD%', BUILD)
  .replace('%CSS%', `css/app-${cssHash}.css`).replace('%JS%', entryRel);
fs.writeFileSync(path.join(DIST, 'index.html'), html);

// 6) service worker: lista de archivos (todo menos el propio sw) con huella
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(DIST, p).split(path.sep).join('/')); } };
walk(DIST);
const shell = files.filter((f) => !/^(sw\.js|LICENCIAS\.txt|cancionero\.json)$/.test(f) && !/^imagenes\/(captura|og)/.test(f) && !f.startsWith('anterior/') && !f.startsWith('oido/'));
const swTpl = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
fs.writeFileSync(path.join(DIST, 'sw.js'), swTpl.replace('%BUILD%', BUILD).replace('%FILES%', JSON.stringify(['./', ...shell])));
fs.writeFileSync(path.join(DIST, 'version.json'), JSON.stringify({ build: BUILD, app: APPV, songs: book.version }));

const kb = (f) => (fs.statSync(path.join(DIST, f)).size / 1024).toFixed(0) + ' KB';
console.log('listo', APPV, '| programa', kb(entryRel), '| estilos', kb(`css/app-${cssHash}.css`), '| archivos', files.length + 1);

if (ENTREGAR) {
  const OUT = '/mnt/user-data/outputs';
  fs.mkdirSync(OUT, { recursive: true });
  execSync(`cd ${DIST} && rm -f ${OUT}/cancionero-v3-para-github.zip && zip -q -r -X ${OUT}/cancionero-v3-para-github.zip .`);
  execSync(`cd ${ROOT} && rm -f ${OUT}/cancionero-v3-proyecto.zip && zip -q -r -X ${OUT}/cancionero-v3-proyecto.zip . -x 'node_modules/*' 'dist/*' 'test/out/*' '.cache/*' '*/__pycache__/*'`);
  console.log('zips en', OUT);
}
