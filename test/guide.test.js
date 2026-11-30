import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idealSizes, shoppingGuide } from '../js/guide.js';
import { sizeFit } from '../js/recommend.js';

test('idealSizes suggests lens-bridge combos that fit the face', () => {
  const g = idealSizes(140);
  assert.equal(g.widthMin, 131);
  assert.equal(g.widthMax, 141);
  assert.ok(g.sizes.length >= 3);
  for (const s of g.sizes) {
    const frame = { lensWidth: s.lens, bridge: s.bridge };
    assert.equal(sizeFit(frame, 140).level, 'great', s.label);
  }
  assert.equal(idealSizes(null), null);
});

test('shoppingGuide gives styles, avoid list and store searches with budget', () => {
  const g = shoppingGuide({ shape: 'round', faceWidthMm: 136 }, { budgetMax: 100 });
  assert.deepEqual(g.great.slice(0, 2), ['rectangle', 'square']);
  assert.ok(g.avoid.includes('round'));
  const shop = g.searches.filter((s) => s.store === 'Google Shopping');
  assert.equal(shop.length, 3);
  assert.match(decodeURIComponent(shop[0].url), /rectangle glasses \d{2}-\d{2} under \$100/);
  assert.ok(g.searches.some((s) => s.store === 'Zenni' && s.url.includes('zennioptical.com')));
});

test('shoppingGuide works with width only or shape only', () => {
  assert.equal(shoppingGuide({ faceWidthMm: 130 }).great.length, 0);
  assert.equal(shoppingGuide({ shape: 'heart' }).size, null);
});
