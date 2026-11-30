import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyShape, summarize, measure, SHAPES } from '../js/faceShape.js';
import { rankFrames, scoreFrame, sizeFit, STYLE_GUIDE } from '../js/recommend.js';
import { CATALOG, totalWidth } from '../js/catalog.js';

test('classifyShape picks the expected shape for prototype-like ratios', () => {
  assert.equal(classifyShape({ lengthToWidth: 1.52, foreheadToCheek: 0.83, jawToCheek: 0.83 }).shape, 'oblong');
  assert.equal(classifyShape({ lengthToWidth: 1.10, foreheadToCheek: 0.82, jawToCheek: 0.80 }).shape, 'round');
  assert.equal(classifyShape({ lengthToWidth: 1.15, foreheadToCheek: 0.87, jawToCheek: 0.92 }).shape, 'square');
  assert.equal(classifyShape({ lengthToWidth: 1.27, foreheadToCheek: 0.91, jawToCheek: 0.68 }).shape, 'heart');
  assert.equal(classifyShape({ lengthToWidth: 1.32, foreheadToCheek: 0.70, jawToCheek: 0.71 }).shape, 'diamond');
});

test('classifyShape scores sum to 1 and handle extreme input', () => {
  const { scores } = classifyShape({ lengthToWidth: 1.3, foreheadToCheek: 0.8, jawToCheek: 0.8 });
  assert.ok(Math.abs(Object.values(scores).reduce((a, b) => a + b) - 1) < 1e-9);
  assert.ok(SHAPES.includes(classifyShape({ lengthToWidth: 9, foreheadToCheek: 9, jawToCheek: 9 }).shape));
});

test('measure + summarize convert pixels to mm using iris size', () => {
  // Fake 478 landmarks on a 1000x1000 image. Iris 11.7px wide -> 1px = 1mm.
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const set = (i, x, y) => { lm[i] = { x: x / 1000, y: y / 1000, z: 0 }; };
  set(10, 500, 300); set(152, 500, 480);          // length 180
  set(234, 430, 400); set(454, 570, 400);         // cheek 140
  set(103, 444, 330); set(332, 556, 330);         // forehead 112
  set(172, 445, 450); set(397, 555, 450);         // jaw 110
  set(1, 500, 400);
  set(468, 468, 380); set(473, 532, 380);         // PD 64
  set(469, 462.15, 380); set(471, 473.85, 380);   // iris 11.7
  set(474, 526.15, 380); set(476, 537.85, 380);
  const m = measure(lm, 1000, 1000);
  assert.ok(m.frontal);
  const p = summarize([m, m, m]);
  assert.equal(p.faceWidthMm, 140);
  assert.equal(p.pdMm, 64);
  assert.equal(p.faceLengthMm, 180);
});

test('sizeFit prefers frames close to face width', () => {
  const f = CATALOG.find((x) => x.id === 'nl-harper'); // 54-18 -> 138mm
  assert.equal(totalWidth(f), 138);
  assert.equal(sizeFit(f, 142).level, 'great');
  assert.equal(sizeFit(f, 120).level, 'too-wide');
  assert.equal(sizeFit(f, 160).level, 'too-narrow');
});

test('rankFrames respects budget, type and hideAvoid', () => {
  const profile = { shape: 'round', faceWidthMm: 138 };
  const r = rankFrames(CATALOG, profile, { budgetMax: 60, type: 'eyeglasses', hideAvoid: true });
  assert.ok(r.length > 0);
  for (const x of r) {
    assert.ok(x.frame.price <= 60);
    assert.equal(x.frame.type, 'eyeglasses');
    assert.ok(!STYLE_GUIDE.round.avoid.includes(x.frame.style));
  }
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1].score >= r[i].score);
});

test('round face ranks rectangles above round frames', () => {
  const p = { shape: 'round', faceWidthMm: 136 };
  const rect = scoreFrame(CATALOG.find((x) => x.id === 'jc-otto'), p);
  const round = scoreFrame(CATALOG.find((x) => x.id === 'nl-ellis'), p);
  assert.ok(rect.score > round.score);
});

test('catalog records are complete and ids unique', () => {
  const ids = new Set();
  for (const f of CATALOG) {
    for (const k of ['id', 'name', 'brand', 'price', 'style', 'type', 'material', 'color', 'lensWidth', 'bridge', 'lensHeight', 'temple']) {
      assert.ok(f[k] !== undefined, `${f.id} missing ${k}`);
    }
    assert.ok(!ids.has(f.id)); ids.add(f.id);
  }
});
