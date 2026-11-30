// Frame catalog.
//
// NOTE: This is SAMPLE data so the app works end-to-end. Brand names are
// placeholders. The shape of each record is what matters: swap in real
// products (from retailer feeds / affiliate APIs) with the same fields.
//
// Sizes follow the standard markings printed on the inside of a temple arm:
//   lensWidth-bridge-temple   e.g. 52-18-145   (all millimetres)
//
// style:    round | oval | rectangle | square | wayfarer | cat-eye |
//           aviator | browline | geometric | oversized
// type:     eyeglasses | sunglasses
// material: acetate | metal | titanium | mixed

export const CATALOG = [
  { id: 'nl-ellis',     name: 'Ellis',      brand: 'Northlight',     price: 95,  style: 'round',     type: 'eyeglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 49, bridge: 21, lensHeight: 45, temple: 145 },
  { id: 'nl-harper',    name: 'Harper',     brand: 'Northlight',     price: 95,  style: 'rectangle', type: 'eyeglasses', material: 'acetate',  color: '#111111', colorName: 'Black',         lensWidth: 54, bridge: 18, lensHeight: 36, temple: 145 },
  { id: 'nl-quinn',     name: 'Quinn',      brand: 'Northlight',     price: 145, style: 'cat-eye',   type: 'eyeglasses', material: 'acetate',  color: '#6b1f2a', colorName: 'Burgundy',      lensWidth: 52, bridge: 17, lensHeight: 40, temple: 140 },
  { id: 'nl-sol-avi',   name: 'Sol Aviator',brand: 'Northlight',     price: 150, style: 'aviator',   type: 'sunglasses', material: 'metal',    color: '#b8964a', colorName: 'Gold',          lensWidth: 58, bridge: 14, lensHeight: 50, temple: 140 },

  { id: 'jc-mira',      name: 'Mira',       brand: 'Juniper & Co',   price: 39,  style: 'oval',      type: 'eyeglasses', material: 'metal',    color: '#9a9a9a', colorName: 'Silver',        lensWidth: 50, bridge: 19, lensHeight: 36, temple: 140 },
  { id: 'jc-otto',      name: 'Otto',       brand: 'Juniper & Co',   price: 29,  style: 'square',    type: 'eyeglasses', material: 'acetate',  color: '#1d3557', colorName: 'Navy',          lensWidth: 51, bridge: 20, lensHeight: 44, temple: 145 },
  { id: 'jc-pike',      name: 'Pike',       brand: 'Juniper & Co',   price: 25,  style: 'wayfarer',  type: 'eyeglasses', material: 'acetate',  color: '#111111', colorName: 'Black',         lensWidth: 52, bridge: 19, lensHeight: 40, temple: 145 },
  { id: 'jc-rue',       name: 'Rue',        brand: 'Juniper & Co',   price: 35,  style: 'cat-eye',   type: 'eyeglasses', material: 'acetate',  color: '#d8b4a0', colorName: 'Blush crystal', lensWidth: 50, bridge: 18, lensHeight: 39, temple: 140 },
  { id: 'jc-hex',       name: 'Hex',        brand: 'Juniper & Co',   price: 45,  style: 'geometric', type: 'eyeglasses', material: 'metal',    color: '#b8964a', colorName: 'Gold',          lensWidth: 51, bridge: 20, lensHeight: 44, temple: 145 },
  { id: 'jc-sunny',     name: 'Sunny',      brand: 'Juniper & Co',   price: 32,  style: 'wayfarer',  type: 'sunglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 54, bridge: 18, lensHeight: 43, temple: 145 },

  { id: 'ff-scout',     name: 'Scout',      brand: 'Fieldframe',     price: 69,  style: 'browline',  type: 'eyeglasses', material: 'mixed',    color: '#2b2118', colorName: 'Tortoise/Gold', lensWidth: 51, bridge: 21, lensHeight: 41, temple: 145 },
  { id: 'ff-ranger',    name: 'Ranger',     brand: 'Fieldframe',     price: 79,  style: 'rectangle', type: 'eyeglasses', material: 'titanium', color: '#4a4a4a', colorName: 'Gunmetal',      lensWidth: 55, bridge: 17, lensHeight: 34, temple: 145 },
  { id: 'ff-wren',      name: 'Wren',       brand: 'Fieldframe',     price: 59,  style: 'round',     type: 'eyeglasses', material: 'metal',    color: '#b8964a', colorName: 'Gold',          lensWidth: 47, bridge: 22, lensHeight: 46, temple: 140 },
  { id: 'ff-bold',      name: 'Bold',       brand: 'Fieldframe',     price: 85,  style: 'oversized', type: 'eyeglasses', material: 'acetate',  color: '#111111', colorName: 'Black',         lensWidth: 56, bridge: 18, lensHeight: 50, temple: 145 },
  { id: 'ff-trail',     name: 'Trail',      brand: 'Fieldframe',     price: 89,  style: 'square',    type: 'sunglasses', material: 'acetate',  color: '#3d4a3a', colorName: 'Olive',         lensWidth: 55, bridge: 19, lensHeight: 46, temple: 145 },

  { id: 'lo-aria',      name: 'Aria',       brand: 'Lumen Optical',  price: 189, style: 'oval',      type: 'eyeglasses', material: 'titanium', color: '#b8964a', colorName: 'Gold',          lensWidth: 51, bridge: 19, lensHeight: 37, temple: 140 },
  { id: 'lo-sterling',  name: 'Sterling',   brand: 'Lumen Optical',  price: 229, style: 'browline',  type: 'eyeglasses', material: 'mixed',    color: '#111111', colorName: 'Black/Silver',  lensWidth: 53, bridge: 20, lensHeight: 42, temple: 145 },
  { id: 'lo-vega',      name: 'Vega',       brand: 'Lumen Optical',  price: 249, style: 'geometric', type: 'eyeglasses', material: 'titanium', color: '#9a9a9a', colorName: 'Silver',        lensWidth: 52, bridge: 19, lensHeight: 45, temple: 145 },
  { id: 'lo-noir',      name: 'Noir',       brand: 'Lumen Optical',  price: 259, style: 'cat-eye',   type: 'sunglasses', material: 'acetate',  color: '#111111', colorName: 'Black',         lensWidth: 55, bridge: 17, lensHeight: 45, temple: 140 },
  { id: 'lo-grand',     name: 'Grand',      brand: 'Lumen Optical',  price: 210, style: 'square',    type: 'eyeglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 55, bridge: 20, lensHeight: 47, temple: 150 },

  { id: 'cl-drift',     name: 'Drift',      brand: 'Coast Line',     price: 55,  style: 'aviator',   type: 'eyeglasses', material: 'metal',    color: '#9a9a9a', colorName: 'Silver',        lensWidth: 56, bridge: 15, lensHeight: 47, temple: 140 },
  { id: 'cl-tide',      name: 'Tide',       brand: 'Coast Line',     price: 49,  style: 'round',     type: 'sunglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 50, bridge: 22, lensHeight: 47, temple: 145 },
  { id: 'cl-reef',      name: 'Reef',       brand: 'Coast Line',     price: 65,  style: 'oversized', type: 'sunglasses', material: 'acetate',  color: '#6b4a3a', colorName: 'Brown',         lensWidth: 58, bridge: 17, lensHeight: 52, temple: 140 },
  { id: 'cl-harbor',    name: 'Harbor',     brand: 'Coast Line',     price: 45,  style: 'rectangle', type: 'eyeglasses', material: 'acetate',  color: '#1d3557', colorName: 'Navy',          lensWidth: 53, bridge: 18, lensHeight: 35, temple: 145 },

  { id: 'ae-summit',    name: 'Summit',     brand: 'Atlas Eyewear',  price: 120, style: 'wayfarer',  type: 'eyeglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 55, bridge: 19, lensHeight: 42, temple: 150 },
  { id: 'ae-ridge',     name: 'Ridge',      brand: 'Atlas Eyewear',  price: 115, style: 'square',    type: 'eyeglasses', material: 'titanium', color: '#4a4a4a', colorName: 'Gunmetal',      lensWidth: 52, bridge: 19, lensHeight: 42, temple: 145 },
  { id: 'ae-mesa',      name: 'Mesa',       brand: 'Atlas Eyewear',  price: 110, style: 'oval',      type: 'eyeglasses', material: 'acetate',  color: '#7a5c3e', colorName: 'Honey',         lensWidth: 53, bridge: 18, lensHeight: 38, temple: 145 },
  { id: 'ae-pilot',     name: 'Pilot',      brand: 'Atlas Eyewear',  price: 135, style: 'aviator',   type: 'sunglasses', material: 'titanium', color: '#4a4a4a', colorName: 'Gunmetal',      lensWidth: 60, bridge: 14, lensHeight: 51, temple: 145 },
  { id: 'ae-petite',    name: 'Petite',     brand: 'Atlas Eyewear',  price: 99,  style: 'cat-eye',   type: 'eyeglasses', material: 'acetate',  color: '#2b2118', colorName: 'Tortoise',      lensWidth: 48, bridge: 17, lensHeight: 37, temple: 135 },
  { id: 'ae-wide',      name: 'Wide Load',  brand: 'Atlas Eyewear',  price: 125, style: 'rectangle', type: 'eyeglasses', material: 'acetate',  color: '#111111', colorName: 'Black',         lensWidth: 58, bridge: 19, lensHeight: 38, temple: 150 },
];

// Approximate overall front width of a frame (what has to fit across your face):
// two lenses + bridge + ~6mm of frame/hinge on each side.
export const ENDPIECE_MM = 6;
export function totalWidth(f) {
  return f.lensWidth * 2 + f.bridge + ENDPIECE_MM * 2;
}

export function sizeLabel(f) {
  const w = totalWidth(f);
  if (w < 128) return 'Narrow';
  if (w <= 138) return 'Medium';
  return 'Wide';
}
