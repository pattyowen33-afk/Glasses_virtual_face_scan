// Face measurement + face-shape classification from MediaPipe Face Landmarker
// output (478 landmarks, including iris points 468-477).
//
// Real-world scale comes from the iris: the human iris is ~11.7mm across with
// very little variation between adults, so iris width in pixels gives us a
// pixels-per-millimetre ratio without needing a credit card or ruler.

export const IRIS_MM = 11.7;

export const SHAPES = ['oval', 'round', 'square', 'heart', 'oblong', 'diamond'];

export const SHAPE_INFO = {
  oval:    'Balanced proportions, slightly longer than wide, with a gently rounded jaw.',
  round:   'Width and length are similar, with soft curves and a rounded jaw.',
  square:  'Strong, wide jaw roughly as wide as your cheekbones and forehead.',
  heart:   'Wider forehead tapering to a narrower jaw and chin.',
  oblong:  'Noticeably longer than wide, with fairly straight sides.',
  diamond: 'Cheekbones are the widest point; forehead and jaw are narrower.',
};

// Landmark indices (MediaPipe canonical face mesh).
const I = {
  top: 10, chin: 152, nose: 1,
  foreheadL: 103, foreheadR: 332,
  cheekL: 234, cheekR: 454,
  jawL: 172, jawR: 397,
  irisA: [469, 471], irisB: [474, 476],
  pupilA: 468, pupilB: 473,
};

const pt = (lm, i, w, h) => ({ x: lm[i].x * w, y: lm[i].y * h });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Raw pixel measurements for one frame of landmarks.
 * Returns null if landmarks are missing.
 */
export function measure(lm, w, h) {
  if (!lm || lm.length < 478) return null;
  const p = (i) => pt(lm, i, w, h);

  const irisPx = (dist(p(I.irisA[0]), p(I.irisA[1])) + dist(p(I.irisB[0]), p(I.irisB[1]))) / 2;
  let a = p(I.pupilA), b = p(I.pupilB);
  if (a.x > b.x) [a, b] = [b, a]; // a = leftmost on screen (handles mirrored video)

  const cheekL = p(I.cheekL), cheekR = p(I.cheekR), nose = p(I.nose);
  const dl = dist(nose, cheekL), dr = dist(nose, cheekR);
  const yawRatio = Math.min(dl, dr) / Math.max(dl, dr); // 1 = facing camera

  return {
    faceLength: dist(p(I.top), p(I.chin)),
    foreheadW: dist(p(I.foreheadL), p(I.foreheadR)),
    cheekW: dist(cheekL, cheekR),
    jawW: dist(p(I.jawL), p(I.jawR)),
    irisPx,
    pdPx: dist(a, b),
    pupilLeft: a,
    pupilRight: b,
    roll: Math.atan2(b.y - a.y, b.x - a.x),
    yawRatio,
    frontal: yawRatio > 0.8 && Math.abs(Math.atan2(b.y - a.y, b.x - a.x)) < 0.17,
  };
}

const median = (xs) => {
  const s = [...xs].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Combine many frames of measurements into a stable face profile (in mm).
 */
export function summarize(samples) {
  const good = samples.filter((s) => s && s.irisPx > 0);
  if (good.length === 0) return null;
  const mm = (key) => median(good.map((s) => (s[key] * IRIS_MM) / s.irisPx));
  const ratio = (num, den) => median(good.map((s) => s[num] / s[den]));

  const ratios = {
    lengthToWidth: ratio('faceLength', 'cheekW'),
    foreheadToCheek: ratio('foreheadW', 'cheekW'),
    jawToCheek: ratio('jawW', 'cheekW'),
  };
  const { shape, scores } = classifyShape(ratios);
  return {
    faceWidthMm: Math.round(mm('cheekW')),
    faceLengthMm: Math.round(mm('faceLength')),
    pdMm: Math.round(mm('pdPx')),
    ratios,
    shape,
    shapeScores: scores,
    samples: good.length,
  };
}

// Prototype ratios for each face shape, as measured with the landmarks above.
// Landmark 10 sits below the hairline, so "length" here is shorter than a
// tape-measure forehead-to-chin. These are starting values meant to be tuned
// with real scans; users can always override the detected shape.
const PROTOTYPES = {
  oval:    { lengthToWidth: 1.30, foreheadToCheek: 0.80, jawToCheek: 0.78 },
  round:   { lengthToWidth: 1.12, foreheadToCheek: 0.82, jawToCheek: 0.80 },
  square:  { lengthToWidth: 1.15, foreheadToCheek: 0.86, jawToCheek: 0.90 },
  heart:   { lengthToWidth: 1.27, foreheadToCheek: 0.90, jawToCheek: 0.70 },
  oblong:  { lengthToWidth: 1.50, foreheadToCheek: 0.83, jawToCheek: 0.83 },
  diamond: { lengthToWidth: 1.32, foreheadToCheek: 0.72, jawToCheek: 0.72 },
};
// How much each ratio matters (inverse of expected spread).
const SCALE = { lengthToWidth: 0.10, foreheadToCheek: 0.05, jawToCheek: 0.05 };

/**
 * Soft classification: returns the best shape plus a probability per shape.
 */
export function classifyShape(ratios) {
  const raw = {};
  for (const shape of SHAPES) {
    let d2 = 0;
    for (const k of Object.keys(SCALE)) {
      const z = (ratios[k] - PROTOTYPES[shape][k]) / SCALE[k];
      d2 += z * z;
    }
    raw[shape] = Math.exp(-0.5 * d2);
  }
  const total = Object.values(raw).reduce((a, b) => a + b, 0) || 1;
  const scores = {};
  for (const s of SHAPES) scores[s] = raw[s] / total;
  // If everything is ~0 (very unusual ratios) fall back to oval.
  const shape = total < 1e-12 ? 'oval' : SHAPES.reduce((best, s) => (scores[s] > scores[best] ? s : best), SHAPES[0]);
  return { shape, scores };
}
