import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferGender, normalizeProduct } from '../js/feed/normalize.js';
import { rankFrames } from '../js/recommend.js';
import { shoppingGuide } from '../js/guide.js';
import { CATALOG, genderOf } from '../js/catalog.js';

test('inferGender reads feed columns and titles', () => {
  assert.equal(inferGender('male'), 'men');
  assert.equal(inferGender('female'), 'women');
  assert.equal(inferGender('Unisex'), 'unisex');
  assert.equal(inferGender(null, "Women's Cat-Eye Glasses"), 'women'); // "women" contains "men"
  assert.equal(inferGender(null, "Mens Square Frames"), 'men');
  assert.equal(inferGender(null, "Men's & Women's Round"), 'unisex');
  assert.equal(inferGender(null, 'Round glasses'), 'unisex');
  assert.equal(inferGender('female', "Men's"), 'women'); // column wins
});

test('normalizeProduct sets gender from a Google feed gender column', () => {
  const { frame } = normalizeProduct({ title: 'Ava Oval Glasses', price: '50 USD', gender: 'female' });
  assert.equal(frame.gender, 'women');
});

test("Men's filter shows men's and unisex, never women's", () => {
  const men = rankFrames(CATALOG, null, { gender: 'men' });
  assert.ok(men.length > 0);
  assert.ok(men.every((r) => genderOf(r.frame) !== 'women'));
  assert.ok(men.some((r) => genderOf(r.frame) === 'unisex'));
  const women = rankFrames(CATALOG, null, { gender: 'women' });
  assert.ok(women.every((r) => genderOf(r.frame) !== 'men'));
  assert.equal(rankFrames(CATALOG, null, { gender: 'all' }).length, CATALOG.length);
  assert.ok(CATALOG.every((f) => ['men', 'women', 'unisex'].includes(f.gender)));
});

test('frames with no gender count as unisex', () => {
  const f = { ...CATALOG[0], gender: undefined };
  assert.equal(rankFrames([f], null, { gender: 'women' }).length, 1);
});

test('store searches include the chosen gender', () => {
  const g = shoppingGuide({ shape: 'round', faceWidthMm: 136 }, { gender: 'women' });
  assert.match(decodeURIComponent(g.searches[0].url), /rectangle women's glasses/);
});
