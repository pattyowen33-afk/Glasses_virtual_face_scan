// Turns one raw product (from any feed format, already flattened to
// key/value pairs) into a FrameFinder catalog record, or explains why it
// was skipped. Pure functions only, so they run in Node and the browser.

// ---------- field aliases ----------
// Affiliate networks all name columns differently. Keys are compared after
// lowercasing and stripping everything but letters/digits.
const ALIASES = {
  id:          ['id', 'sku', 'productid', 'itemid', 'aid', 'merchantproductid', 'gid'],
  groupId:     ['itemgroupid', 'parentsku', 'groupid'],
  title:       ['title', 'name', 'productname'],
  description: ['description', 'longdescription', 'shortdescription', 'bodyhtml', 'productdescription'],
  price:       ['price', 'searchprice', 'storeprice', 'displayprice'],
  regularPrice:['retailprice', 'compareatprice', 'listprice', 'msrp', 'rrp', 'originalprice'],
  salePrice:   ['saleprice', 'specialprice', 'promoprice'],
  currency:    ['currency', 'currencycode'],
  link:        ['link', 'buyurl', 'deeplink', 'awdeeplink', 'clickurl', 'linkurl', 'producturl', 'url', 'trackinglink'],
  image:       ['imagelink', 'imageurl', 'largeimage', 'awimageurl', 'image', 'imagesrc', 'mainimage'],
  brand:       ['brand', 'brandname', 'manufacturer', 'manufacturername', 'vendor', 'advertisername'],
  color:       ['color', 'colour', 'framecolor', 'framecolour'],
  category:    ['producttype', 'googleproductcategory', 'category', 'categoryname', 'merchantcategory', 'advertisercategory'],
  material:    ['material', 'framematerial'],
  size:        ['size', 'framesize', 'dimensions', 'variantsize'],
  tags:        ['tags', 'keywords', 'customlabel0', 'customlabel1'],
  lensWidth:   ['lenswidth', 'eyesize'],
  bridge:      ['bridge', 'bridgewidth', 'bridgesize'],
  temple:      ['temple', 'templelength', 'templesize', 'armlength'],
  lensHeight:  ['lensheight', 'bheight', 'b'],
  frameWidth:  ['framewidth', 'totalwidth', 'overallwidth'],
  availability:['availability', 'instock', 'stock'],
  gender:      ['gender', 'targetgender', 'department', 'agegroupgender'],
};

const keyOf = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');

export function resolveFields(flat) {
  const byKey = {};
  for (const [k, v] of Object.entries(flat)) {
    if (v == null || v === '') continue;
    const kk = keyOf(k);
    if (!(kk in byKey)) byKey[kk] = v;
  }
  const out = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    for (const n of names) {
      if (n in byKey) { out[field] = String(byKey[n]).trim(); break; }
    }
  }
  return out;
}

// ---------- text helpers ----------

export function stripHtml(s = '') {
  return String(s)
    .replace(/<(br|\/p|\/li|\/div|\/tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').trim();
}

// Remove "great for round faces" style phrases so face-shape advice in a
// description isn't mistaken for the frame's own shape.
const FACE_ADVICE = /\b(?:for|suits?|flatters?|complements?|balances?|works? (?:well )?(?:with|on))\b[^.;\n]{0,40}?\b(?:round|oval|square|heart|oblong|diamond|long)(?:[\s-]shaped)?\s+(?:faces?|face shapes?)\b/gi;
const FACE_ADVICE_2 = /\b(?:round|oval|square|heart|oblong|diamond|long)(?:[\s-]shaped)?\s+faces?\b/gi;
const cleanAdvice = (s) => s.replace(FACE_ADVICE, ' ').replace(FACE_ADVICE_2, ' ');

// ---------- inference ----------

// Order matters: most specific first.
const STYLE_RULES = [
  ['cat-eye',   /\bcat[\s-]?eyes?\b|\bbutterfly\b/i],
  ['aviator',   /\baviators?\b|\bpilot\b|\bteardrop\b/i],
  ['browline',  /\bbrow[\s-]?line\b|\bclubmaster\b|\bclub[\s-]?round\b/i],
  ['wayfarer',  /\bwayfarers?\b|\bd[\s-]?frame\b|\bkeyhole\b/i],
  ['geometric', /\bgeometric\b|\bhexagon(?:al)?\b|\boctagon(?:al)?\b|\bpolygon(?:al)?\b|\bpentagon(?:al)?\b/i],
  ['oversized', /\boversized?\b/i],
  ['round',     /\bround\b|\bpanto[s]?\b|\bcircle\b|\bp3\b/i],
  ['oval',      /\boval\b/i],
  ['square',    /\bsquare\b/i],
  ['rectangle', /\brectang(?:le|ular)\b/i],
];

// Fields checked in priority order: the first one that names a style wins.
export function inferStyle(...texts) {
  for (const t of texts) {
    if (!t) continue;
    const s = cleanAdvice(String(t));
    for (const [style, re] of STYLE_RULES) if (re.test(s)) return style;
  }
  return null;
}

export function inferType(text) {
  return /\bsun[\s-]?glass(?:es)?\b|\bsunnies\b|\bshades\b|\bpolari[sz]ed\b/i.test(text) ? 'sunglasses' : 'eyeglasses';
}

// men | women | unisex. A dedicated gender column wins; otherwise look for
// "men's" / "women's" in the text. Both or neither → unisex.
export function inferGender(field, text = '') {
  const read = (t) => {
    const s = String(t || '').toLowerCase();
    if (/\bunisex\b|\ball genders?\b/.test(s)) return 'unisex';
    const m = /\b(?:men|mens|men's|man|male|boys?|gents?)\b/.test(s);
    const w = /\b(?:women|womens|women's|woman|female|ladies|girls?)\b/.test(s);
    if (m && w) return 'unisex';
    return m ? 'men' : w ? 'women' : null;
  };
  return read(field) || read(text) || 'unisex';
}

export function inferMaterial(text) {
  const t = text.toLowerCase();
  const metal = /\btitanium\b/.test(t) ? 'titanium'
    : /\b(?:metal|stainless|steel|wire|alloy|monel|aluminum|aluminium)\b/.test(t) ? 'metal' : null;
  const plastic = /\b(?:acetate|plastic|tr[\s-]?90|nylon|injected|propionate|bio[\s-]?acetate)\b/.test(t);
  if (/\b(?:mixed|combination|combo)\b/.test(t) || (metal && plastic)) return 'mixed';
  if (metal) return metal;
  if (plastic) return 'acetate';
  return null;
}

const COLORS = [
  [/tortoise|havana|tortoiseshell/, '#4a2e1c', 'Tortoise'],
  [/burgundy|wine|maroon|oxblood/, '#6b1f2a', 'Burgundy'],
  [/gunmetal|graphite/, '#4a4a4a', 'Gunmetal'],
  [/rose gold/, '#c48f7a', 'Rose gold'],
  [/gold|brass/, '#b8964a', 'Gold'],
  [/silver|chrome/, '#9a9a9a', 'Silver'],
  [/navy/, '#1d3557', 'Navy'],
  [/blue|indigo|teal/, '#2f5d8a', 'Blue'],
  [/crystal|clear|transparent/, '#c9cfd4', 'Clear'],
  [/pink|blush|rose/, '#d8a0a8', 'Pink'],
  [/red|cherry/, '#a3262a', 'Red'],
  [/green|olive|emerald|sage/, '#3d5a3a', 'Green'],
  [/purple|violet|lilac|plum/, '#5b3a6b', 'Purple'],
  [/brown|honey|amber|caramel|walnut|chestnut/, '#6b4a2e', 'Brown'],
  [/grey|gray|smoke|slate/, '#6f6f6f', 'Grey'],
  [/white|ivory|cream/, '#e8e4dc', 'White'],
  [/orange/, '#c8632b', 'Orange'],
  [/yellow/, '#c9a227', 'Yellow'],
  [/black|matte black|jet/, '#151515', 'Black'],
];

export function inferColor(...texts) {
  // Only the first argument is a dedicated colour field whose wording we keep;
  // matches in titles/tags get the generic label.
  for (const [i, t] of texts.entries()) {
    if (!t) continue;
    const s = String(t).toLowerCase();
    for (const [re, hex, label] of COLORS) if (re.test(s)) return { hex, label: i === 0 ? titleCase(t, label) : label };
  }
  return { hex: '#2a2a2a', label: 'Unknown' };
}
function titleCase(original, fallback) {
  const s = String(original).trim();
  return s && s.length <= 28 && !/[<>]/.test(s) ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : fallback;
}

// ---------- sizes ----------

const inRange = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const num = (s) => (s == null ? NaN : parseFloat(String(s).replace(',', '.')));

/**
 * Pull lens width / bridge / temple / lens height / frame width (mm) out of
 * free text. Understands "52-18-145", "52□18 145", "52/18/145" and labelled
 * forms like "Lens width: 52 mm".
 */
export function parseSizes(text) {
  const out = {};
  if (!text) return out;
  const t = String(text);

  const triple = /(?<!\d)(\d{2})\s*(?:mm)?\s*[-–—□■x×\/|]\s*(\d{2})\s*(?:mm)?\s*[-–—□■x×\/|\s]\s*(\d{3})(?!\d)/g;
  for (const m of t.matchAll(triple)) {
    const [a, b, c] = [num(m[1]), num(m[2]), num(m[3])];
    if (inRange(a, 38, 66) && inRange(b, 12, 26) && inRange(c, 120, 160)) {
      Object.assign(out, { lensWidth: a, bridge: b, temple: c });
      break;
    }
  }

  const labelled = [
    ['lensWidth',  /\b(?:lens|eye)\s*(?:width|size)\b[^0-9\n]{0,12}(\d{2}(?:[.,]\d)?)/i, 38, 66],
    ['bridge',     /\bbridge(?:\s*(?:width|size))?\b[^0-9\n]{0,12}(\d{2}(?:[.,]\d)?)/i, 12, 26],
    ['temple',     /\b(?:temple|arm)(?:\s*(?:length|size))?\b[^0-9\n]{0,12}(\d{3})/i, 120, 160],
    ['lensHeight', /\blens\s*height\b[^0-9\n]{0,12}(\d{2}(?:[.,]\d)?)/i, 22, 62],
    ['frameWidth', /\b(?:frame|total|overall)\s*width\b[^0-9\n]{0,12}(\d{3}(?:[.,]\d)?)/i, 105, 165],
  ];
  for (const [k, re, lo, hi] of labelled) {
    if (out[k] != null) continue;
    const m = t.match(re);
    if (m && inRange(num(m[1]), lo, hi)) out[k] = num(m[1]);
  }
  return out;
}

// Typical lens height / lens width by style, used when a listing omits height.
const HEIGHT_RATIO = {
  round: 0.92, oval: 0.72, rectangle: 0.66, square: 0.84, wayfarer: 0.78, 'cat-eye': 0.76,
  aviator: 0.86, browline: 0.8, geometric: 0.86, oversized: 0.9,
};

export function estimateLensHeight(style, lensWidth) {
  return Math.round(lensWidth * (HEIGHT_RATIO[style] ?? 0.8));
}

// ---------- filtering ----------

const NOT_FRAMES = /\b(?:cases?|cloths?|cleaners?|cleaning|sprays?|contacts?|contact lens(?:es)?|solution|gift ?cards?|chains?|straps?|cords?|lanyards?|kits?|insurance|warranty|repair|replacement lens(?:es)?|clip[\s-]?ons?|readers? pouch|pouch|accessor(?:y|ies)|eye ?drops?|vitamins?|goggles?|ski|swim|safety glasses|frames? for (?:photos?|pictures?)|picture frames?|photo frames?)\b/i;
const IS_EYEWEAR = /\b(?:glasses|eyeglass(?:es)?|sun[\s-]?glass(?:es)?|spectacles?|eyewear|optical|frames?|readers?|blue[\s-]?light|rx)\b/i;

// ---------- main ----------

const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);

export function parsePrice(s) {
  if (s == null) return { amount: NaN, currency: null };
  const str = String(s);
  const cur = (str.match(/\b([A-Z]{3})\b/) || [])[1] || (str.includes('$') ? 'USD' : str.includes('£') ? 'GBP' : str.includes('€') ? 'EUR' : null);
  const m = str.replace(/,(?=\d{3}\b)/g, '').match(/(\d+(?:[.,]\d{1,2})?)/);
  return { amount: m ? parseFloat(m[1].replace(',', '.')) : NaN, currency: cur };
}

/**
 * @param flat     raw key/value product from a feed
 * @param options  { brand, source, assumeEyewear, defaultStyle, requireSize, currency }
 * @returns { frame } or { skip: reason }
 */
export function normalizeProduct(flat, options = {}) {
  const f = resolveFields(flat);
  const title = stripHtml(f.title || '');
  if (!title) return { skip: 'no title' };
  const description = stripHtml(f.description || '');
  const category = stripHtml(f.category || '');
  const tags = stripHtml(f.tags || '');
  const all = [title, category, tags, f.size, f.material, f.color, description].filter(Boolean).join(' \n ');

  if (NOT_FRAMES.test(title)) return { skip: 'not a frame (accessory/other)' };
  if (!options.assumeEyewear && !IS_EYEWEAR.test(`${title} ${category} ${tags}`)) return { skip: 'not eyewear' };
  if (f.availability && /out[\s_-]?of[\s_-]?stock|discontinued|false|^0$/i.test(f.availability)) return { skip: 'out of stock' };

  const style = inferStyle(title, tags, category, f.size, description) || options.defaultStyle || null;
  if (!style) return { skip: 'style unknown' };

  const p = parsePrice(f.salePrice || f.price || f.regularPrice);
  const regular = parsePrice(f.regularPrice || f.price);
  if (!Number.isFinite(p.amount) || p.amount <= 0) return { skip: 'no price' };

  const sizes = {
    ...parseSizes(all),
    ...Object.fromEntries(['lensWidth', 'bridge', 'temple', 'lensHeight', 'frameWidth']
      .map((k) => [k, num(f[k])]).filter(([, v]) => Number.isFinite(v))),
  };
  const sizeKnown = Number.isFinite(sizes.lensWidth) && Number.isFinite(sizes.bridge);
  if (options.requireSize && !sizeKnown && !Number.isFinite(sizes.frameWidth)) return { skip: 'no size' };

  // Fill in drawing dimensions if missing so try-on still works.
  const lensWidth = sizes.lensWidth ?? 52;
  const bridge = sizes.bridge ?? 18;
  const lensHeight = sizes.lensHeight ?? estimateLensHeight(style, lensWidth);

  const brand = stripHtml(options.brand || f.brand || 'Unknown brand');
  const color = inferColor(f.color, title, tags);
  const sourceId = f.id || f.link || title;

  const frame = {
    id: `${slug(brand)}-${slug(sourceId)}`.slice(0, 80),
    name: cleanTitle(title, brand),
    brand,
    price: Math.round(p.amount * 100) / 100,
    currency: p.currency || options.currency || 'USD',
    style,
    type: inferType(all),
    gender: inferGender(f.gender, `${title} ${category} ${tags}`),
    material: inferMaterial(`${f.material || ''} ${title} ${tags} ${description}`),
    color: color.hex,
    colorName: color.label,
    lensWidth, bridge, lensHeight,
    temple: sizes.temple ?? null,
    sizeKnown,
    url: f.link || null,
    image: f.image || null,
    source: options.source || null,
  };
  if (Number.isFinite(sizes.frameWidth)) frame.frameWidth = sizes.frameWidth;
  if (Number.isFinite(regular.amount) && regular.amount > frame.price) frame.regularPrice = regular.amount;
  if (f.groupId) frame.groupId = f.groupId;
  return { frame };
}

function cleanTitle(title, brand) {
  let t = title;
  if (brand && t.toLowerCase().startsWith(brand.toLowerCase())) t = t.slice(brand.length).replace(/^[\s\-–|:]+/, '');
  return (t || title).slice(0, 80);
}
