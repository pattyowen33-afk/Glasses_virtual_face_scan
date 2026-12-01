// "What to look for" guide: turns a face profile into styles to shop for,
// the size numbers to look for on a listing, and ready-made store searches.

import { STYLE_GUIDE, STYLE_LABEL } from './recommend.js';
import { ENDPIECE_MM } from './catalog.js';

// Stores searched via Google "site:" queries, so no store-specific URL
// formats to break.
export const STORES = [
  { name: 'Zenni', site: 'zennioptical.com' },
  { name: 'EyeBuyDirect', site: 'eyebuydirect.com' },
  { name: 'Warby Parker', site: 'warbyparker.com' },
  { name: 'GlassesUSA', site: 'glassesusa.com' },
];

/**
 * Frame sizes ("lens-bridge") whose overall width fits a face.
 * Overall width ≈ 2 × lens + bridge + 2 × endpiece.
 */
export function idealSizes(faceWidthMm) {
  if (!faceWidthMm) return null;
  const ideal = faceWidthMm - 4;
  const sizes = [];
  for (const bridge of [16, 18, 20, 22]) {
    const lens = Math.round((ideal - ENDPIECE_MM * 2 - bridge) / 2);
    if (lens >= 44 && lens <= 60) sizes.push({ lens, bridge, label: `${lens}-${bridge}` });
  }
  return { widthMin: ideal - 5, widthMax: ideal + 5, sizes };
}

export function shoppingGuide(profile, prefs = {}) {
  const shape = profile?.shape;
  const g = STYLE_GUIDE[shape];
  const great = g ? g.great : [];
  const avoid = g ? g.avoid : [];
  const size = idealSizes(profile?.faceWidthMm);
  const who = prefs.gender === 'men' ? "men's " : prefs.gender === 'women' ? "women's " : '';
  const kind = who + (prefs.type === 'sunglasses' ? 'sunglasses' : 'glasses');
  const budget = prefs.budgetMax != null ? ` under $${prefs.budgetMax}` : '';

  const topStyles = great.slice(0, 3);
  const styleWords = topStyles.length ? topStyles.map((s) => STYLE_LABEL[s].toLowerCase()) : [''];
  const sizeHint = size?.sizes[1]?.label ?? size?.sizes[0]?.label ?? '';

  const searches = [];
  for (const style of styleWords) {
    const q = [style, kind, sizeHint].filter(Boolean).join(' ') + budget;
    searches.push({
      label: `${style ? STYLE_LABEL[topStyles[styleWords.indexOf(style)]] : 'All'} ${kind}`,
      url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`,
      store: 'Google Shopping',
    });
  }
  const mainStyle = styleWords[0];
  for (const s of STORES) {
    const q = `site:${s.site} ${[mainStyle, kind].filter(Boolean).join(' ')}`;
    searches.push({ label: s.name, url: `https://www.google.com/search?q=${encodeURIComponent(q)}`, store: s.name });
  }

  return { shape, great, avoid, size, searches };
}
