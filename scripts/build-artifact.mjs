#!/usr/bin/env node
// Packs the app into dist/ as a single self-contained page plus the face
// scanner's wasm and model, for hosting where only a few CDNs are allowed
// (e.g. a claude.ai artifact). CSS and JS are inlined; MediaPipe's JS still
// loads from jsDelivr, while its wasm binary and model are served next to
// the page.
//
//   npm run build:artifact
//
// Output: dist/framefinder.html, dist/vision_wasm_internal.wasm, dist/face_landmarker.b64.txt

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
fs.mkdirSync(DIST, { recursive: true });

const js = (await build({
  entryPoints: [path.join(ROOT, 'js/app.js')],
  bundle: true, format: 'esm', minify: true, write: false, target: 'es2020',
  logLevel: 'error',
})).outputFiles[0].text;

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'css/styles.css'), 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const desc = (html.match(/<meta name="description"[^>]*>/) || [''])[0];
const body = html.match(/<body>([\s\S]*)<\/body>/)[1].replace(/<script type="module" src="js\/app.js"><\/script>/, '');
const safeJs = js.replace(/<\/script/gi, '<\\/script');

fs.writeFileSync(path.join(DIST, 'framefinder.html'), `${title}
${desc}
<style>
${css}
</style>
${body.trim()}
<script>window.FRAMEFINDER_HOSTED = { wasm: 'vision_wasm_internal.wasm', modelBase64: 'face_landmarker.b64.txt' };</script>
<script type="module">${safeJs}</script>
`);

const wasm = path.join(ROOT, 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm');
fs.copyFileSync(wasm, path.join(DIST, 'vision_wasm_internal.wasm'));
const modelOut = path.join(DIST, 'face_landmarker.task');
if (!fs.existsSync(modelOut)) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
  fs.writeFileSync(modelOut, Buffer.from(await res.arrayBuffer()));
}
// Artifact hosting only serves web file types, so ship the model as base64 text.
fs.writeFileSync(path.join(DIST, 'face_landmarker.b64.txt'), fs.readFileSync(modelOut).toString('base64'));
for (const f of fs.readdirSync(DIST)) console.log(`dist/${f}  ${(fs.statSync(path.join(DIST, f)).size / 1e6).toFixed(2)} MB`);
