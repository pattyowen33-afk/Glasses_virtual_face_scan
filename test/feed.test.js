import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { parseFeed, parseCsv } from '../scripts/lib/parsers.js';
import { normalizeProduct, parseSizes, inferStyle, inferMaterial, parsePrice } from '../js/feed/normalize.js';
import { totalWidth } from '../js/catalog.js';
import { scoreFrame } from '../js/recommend.js';

const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url);
const normalizeAll = (items, opts) => items.map((i) => normalizeProduct(i, opts));

test('parseSizes handles common size formats', () => {
  assert.deepEqual(parseSizes('Size 52-18-145'), { lensWidth: 52, bridge: 18, temple: 145 });
  assert.deepEqual(parseSizes('48□22 145.'), { lensWidth: 48, bridge: 22, temple: 145 });
  assert.deepEqual(parseSizes('54/16/140mm'), { lensWidth: 54, bridge: 16, temple: 140 });
  assert.deepEqual(parseSizes('Lens Width: 51 mm, Bridge Width: 19mm, Temple Length: 145 mm, Lens Height: 40mm'),
    { lensWidth: 51, bridge: 19, temple: 145, lensHeight: 40 });
  assert.deepEqual(parseSizes('Frame width 138 mm'), { frameWidth: 138 });
  assert.deepEqual(parseSizes('Order 12-34-5678 ships 2024-11-30'), {}); // not sizes
});

test('inferStyle ignores face-shape advice', () => {
  assert.equal(inferStyle('Marlow Eyeglasses', 'A bold square frame. Perfect for round faces.'), 'square');
  assert.equal(inferStyle('Great for oval faces'), null);
  assert.equal(inferStyle('Clubmaster style'), 'browline');
  assert.equal(inferStyle('shape:wayfarer'), 'wayfarer');
});

test('inferMaterial and parsePrice', () => {
  assert.equal(inferMaterial('acetate and titanium'), 'mixed');
  assert.equal(inferMaterial('stainless steel'), 'metal');
  assert.equal(inferMaterial('TR-90 nylon'), 'acetate');
  assert.equal(inferMaterial('lovely'), null);
  assert.deepEqual(parsePrice('1,299.00 USD'), { amount: 1299, currency: 'USD' });
  assert.deepEqual(parsePrice('£45'), { amount: 45, currency: 'GBP' });
});

test('Google Merchant XML feed', () => {
  const items = parseFeed(fs.readFileSync(fx('google-merchant.xml'), 'utf8'));
  assert.equal(items.length, 5);
  const r = normalizeAll(items);
  const kept = r.filter((x) => x.frame).map((x) => x.frame);
  assert.deepEqual(r.filter((x) => x.skip).map((x) => x.skip).sort(), ['not a frame (accessory/other)', 'out of stock', 'style unknown']);
  const marlow = kept.find((f) => f.id.includes('1001'));
  assert.equal(marlow.style, 'square');
  assert.equal(marlow.price, 99);
  assert.equal(marlow.regularPrice, 129);
  assert.equal(marlow.lensHeight, 44);
  assert.equal(marlow.url, 'https://example.com/track?id=1001&aff=123');
  assert.equal(totalWidth(marlow), 52 * 2 + 19 + 12);
  const juno = kept.find((f) => f.id.includes('2002'));
  assert.equal(juno.type, 'sunglasses');
  assert.equal(juno.style, 'cat-eye');
  assert.equal(juno.material, 'mixed');
});

test('affiliate CSV export (gzipped, quoted fields)', () => {
  const text = zlib.gunzipSync(fs.readFileSync(fx('network-export.csv.gz'))).toString();
  const items = parseFeed(text);
  assert.equal(items.length, 4);
  assert.match(items[0].DESCRIPTION, /"bio-acetate"/);
  const kept = normalizeAll(items).filter((x) => x.frame).map((x) => x.frame);
  assert.equal(kept.length, 3);
  const hollis = kept.find((f) => f.name.startsWith('Hollis'));
  assert.equal(hollis.brand, 'Sample Frames Co');
  assert.equal(hollis.lensWidth, 48);
  assert.equal(hollis.style, 'round');
  const atlas = kept.find((f) => f.name.startsWith('Atlas'));
  assert.deepEqual([atlas.lensWidth, atlas.bridge, atlas.temple, atlas.material], [50, 21, 140, 'titanium']);
});

test('Shopify products.json', () => {
  const items = parseFeed(fs.readFileSync(fx('shopify-products.json'), 'utf8'), { baseUrl: 'https://demo.example.net' });
  const kept = normalizeAll(items).filter((x) => x.frame).map((x) => x.frame);
  assert.equal(kept.length, 2);
  const rowan = kept.find((f) => f.name === 'Rowan');
  assert.equal(rowan.style, 'wayfarer');
  assert.equal(rowan.sizeKnown, false);
  assert.equal(rowan.regularPrice, 120);
  assert.equal(rowan.url, 'https://demo.example.net/products/rowan');
  assert.equal(totalWidth(rowan), null);
});

test('frames without a listed size get a below-average size score', () => {
  const unsized = { style: 'square', sizeKnown: false, lensWidth: 52, bridge: 18 };
  const r = scoreFrame(unsized, { shape: 'round', faceWidthMm: 140 });
  assert.equal(r.size.level, 'unlisted');
  assert.equal(r.score, Math.round((0.6 * 1 + 0.4 * 0.35) * 100));
});

test('parseCsv detects tab delimiters', () => {
  const rows = parseCsv('id\ttitle\tprice\n1\tRound glasses\t10 USD\n');
  assert.deepEqual(rows, [{ id: '1', title: 'Round glasses', price: '10 USD' }]);
});

test('CLI imports and merges into one catalog', () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ff-')), 'catalog.json');
  const cli = new URL('../scripts/import-feed.js', import.meta.url).pathname;
  execFileSync('node', [cli, fx('google-merchant.xml').pathname, '--out', out], { stdio: 'pipe' });
  execFileSync('node', [cli, fx('shopify-products.json').pathname, '--merge', '--base-url', 'https://demo.example.net', '--out', out], { stdio: 'pipe' });
  const data = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(data.frames.length, 4);
  assert.equal(data.sources.length, 2);
});
