import { totalWidth, genderOf } from './catalog.js';

// Common optician / stylist guidance: frames that contrast with your face
// shape tend to balance it. great = strong match, good = fine, avoid = tends
// to exaggerate the shape. Anything not listed is neutral.
export const STYLE_GUIDE = {
  oval:    { great: ['wayfarer', 'square', 'aviator', 'geometric', 'rectangle'], good: ['round', 'cat-eye', 'browline', 'oval', 'oversized'], avoid: [] },
  round:   { great: ['rectangle', 'square', 'wayfarer', 'geometric'], good: ['browline', 'cat-eye'], avoid: ['round', 'oval', 'oversized'] },
  square:  { great: ['round', 'oval', 'cat-eye', 'aviator'], good: ['browline', 'oversized'], avoid: ['square', 'rectangle', 'geometric'] },
  heart:   { great: ['aviator', 'round', 'oval'], good: ['rectangle', 'geometric'], avoid: ['cat-eye', 'browline', 'oversized'] },
  oblong:  { great: ['oversized', 'square', 'wayfarer', 'aviator'], good: ['round', 'geometric', 'browline'], avoid: ['rectangle', 'oval'] },
  diamond: { great: ['cat-eye', 'oval', 'browline'], good: ['round', 'aviator', 'rectangle'], avoid: ['square', 'geometric'] },
};

export const STYLE_LABEL = {
  round: 'Round', oval: 'Oval', rectangle: 'Rectangle', square: 'Square',
  wayfarer: 'Wayfarer', 'cat-eye': 'Cat-eye', aviator: 'Aviator',
  browline: 'Browline', geometric: 'Geometric', oversized: 'Oversized',
};

export function styleFit(style, shape) {
  const g = STYLE_GUIDE[shape];
  if (!g) return { score: 0.5, level: 'neutral' };
  if (g.great.includes(style)) return { score: 1, level: 'great' };
  if (g.good.includes(style)) return { score: 0.7, level: 'good' };
  if (g.avoid.includes(style)) return { score: 0.1, level: 'avoid' };
  return { score: 0.5, level: 'neutral' };
}

// A frame should be about as wide as your face at the temples, give or take a
// few mm. faceWidthMm here is measured cheek-to-cheek near the ears.
export function sizeFit(frame, faceWidthMm) {
  if (!faceWidthMm) return { score: 0.5, diff: null, level: 'unknown' };
  const width = totalWidth(frame);
  if (width == null) return { score: 0.35, diff: null, level: 'unlisted' };
  const ideal = faceWidthMm - 4;
  const diff = width - ideal; // + = frame wider than ideal
  const score = Math.max(0, 1 - Math.abs(diff) / 14);
  let level = 'good';
  if (Math.abs(diff) <= 5) level = 'great';
  else if (diff > 9) level = 'too-wide';
  else if (diff < -9) level = 'too-narrow';
  return { score, diff, level };
}

export function scoreFrame(frame, profile) {
  const shape = profile?.shape;
  const sf = styleFit(frame.style, shape);
  const zf = sizeFit(frame, profile?.faceWidthMm);
  const reasons = [];

  if (shape) {
    const label = STYLE_LABEL[frame.style];
    if (sf.level === 'great') reasons.push({ good: true, text: `${label} frames flatter ${shape} faces` });
    else if (sf.level === 'good') reasons.push({ good: true, text: `${label} works with ${shape} faces` });
    else if (sf.level === 'avoid') reasons.push({ good: false, text: `${label} can exaggerate a ${shape} face` });
  }
  if (zf.level === 'great') reasons.push({ good: true, text: 'Width fits your face' });
  else if (zf.level === 'too-wide') reasons.push({ good: false, text: `About ${Math.round(zf.diff)}mm wide for you` });
  else if (zf.level === 'too-narrow') reasons.push({ good: false, text: `About ${Math.round(-zf.diff)}mm narrow for you` });

  else if (zf.level === 'unlisted') reasons.push({ good: false, text: 'Seller doesn\'t list frame size' });

  // Frames with no listed size get a below-average size score so they aren't
  // ranked above frames we know fit.
  const hasSize = zf.level !== 'unknown';
  const score = hasSize ? 0.6 * sf.score + 0.4 * zf.score : sf.score;
  return { score: Math.round(score * 100), style: sf, size: zf, reasons };
}

/**
 * Filter by preferences then rank.
 * prefs: { budgetMax: number|null, type: 'all'|'eyeglasses'|'sunglasses', gender: 'all'|'men'|'women',
 *          material: 'all'|..., sort: 'match'|'price-asc'|'price-desc', hideAvoid: bool }
 */
export function rankFrames(catalog, profile, prefs = {}) {
  const { budgetMax = null, type = 'all', material = 'all', sort = 'match', hideAvoid = false, gender = 'all' } = prefs;
  let list = catalog
    .filter((f) => budgetMax == null || f.price <= budgetMax)
    .filter((f) => type === 'all' || f.type === type)
    // "Men's" shows men's + unisex frames; "Women's" shows women's + unisex.
    .filter((f) => gender === 'all' || genderOf(f) === gender || genderOf(f) === 'unisex')
    .filter((f) => material === 'all' || f.material === material)
    .map((f) => ({ frame: f, ...scoreFrame(f, profile) }));

  if (hideAvoid && profile?.shape) list = list.filter((r) => r.style.level !== 'avoid');

  const byPrice = (a, b) => a.frame.price - b.frame.price;
  if (sort === 'price-asc') list.sort(byPrice);
  else if (sort === 'price-desc') list.sort((a, b) => -byPrice(a, b));
  else list.sort((a, b) => b.score - a.score || byPrice(a, b));
  return list;
}
