// Procedural glasses renderer. Everything is drawn in millimetres with the
// origin at the centre of the bridge (y points down), so the same drawing is
// used for catalog thumbnails and for the live try-on overlay.

import { totalWidth, ENDPIECE_MM } from './catalog.js';

const THICKNESS = { acetate: 2.6, metal: 1.0, titanium: 0.9, mixed: 1.2 };

// Traces one lens outline. side = -1 for the lens on the left of the image,
// +1 for the right; "outer" is toward the temple.
function lensPath(ctx, style, cx, w, h, side) {
  const hw = w / 2, hh = h / 2;
  const o = side;        // outer direction
  ctx.beginPath();
  switch (style) {
    case 'round':
    case 'oval':
      ctx.ellipse(cx, 0, hw, hh, 0, 0, Math.PI * 2);
      break;

    case 'rectangle':
      ctx.roundRect(cx - hw, -hh, w, h, Math.min(5, hh * 0.35));
      break;

    case 'square':
      ctx.roundRect(cx - hw, -hh, w, h, Math.min(7, hh * 0.3));
      break;

    case 'oversized':
      ctx.roundRect(cx - hw, -hh, w, h, hh * 0.45);
      break;

    case 'wayfarer': {
      // Wider at the top, tapering toward the bottom.
      const inset = w * 0.1;
      const r = 4;
      const tl = { x: cx - hw, y: -hh }, tr = { x: cx + hw, y: -hh };
      const br = { x: cx + hw - inset, y: hh }, bl = { x: cx - hw + inset, y: hh };
      ctx.moveTo(tl.x + r, tl.y);
      ctx.arcTo(tr.x, tr.y, br.x, br.y, r);
      ctx.arcTo(br.x, br.y, bl.x, bl.y, r * 2);
      ctx.arcTo(bl.x, bl.y, tl.x, tl.y, r * 2);
      ctx.arcTo(tl.x, tl.y, tr.x, tr.y, r);
      ctx.closePath();
      break;
    }

    case 'cat-eye': {
      const inner = cx - o * hw, outer = cx + o * hw;
      ctx.moveTo(inner, -hh * 0.55);
      ctx.quadraticCurveTo(cx, -hh * 1.0, outer + o * w * 0.08, -hh * 1.15); // swept-up top
      ctx.quadraticCurveTo(outer + o * w * 0.02, hh * 0.1, cx + o * hw * 0.55, hh * 0.85);
      ctx.quadraticCurveTo(cx, hh * 1.15, inner + o * hw * 0.1, hh * 0.6);
      ctx.quadraticCurveTo(inner - o * w * 0.03, 0, inner, -hh * 0.55);
      ctx.closePath();
      break;
    }

    case 'aviator': {
      // Teardrop: flat-ish top, deepest point toward the nose.
      const inner = cx - o * hw, outer = cx + o * hw;
      ctx.moveTo(inner, -hh * 0.8);
      ctx.quadraticCurveTo(cx, -hh * 1.05, outer, -hh * 0.75);
      ctx.bezierCurveTo(outer + o * w * 0.05, hh * 0.3, cx + o * hw * 0.3, hh * 1.05, cx - o * hw * 0.25, hh);
      ctx.bezierCurveTo(inner - o * w * 0.02, hh * 0.9, inner - o * w * 0.04, 0, inner, -hh * 0.8);
      ctx.closePath();
      break;
    }

    case 'browline':
      ctx.roundRect(cx - hw, -hh, w, h, [hh * 0.25, hh * 0.25, hh * 0.9, hh * 0.9]);
      break;

    case 'geometric': {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const x = cx + Math.cos(a) * hw, y = Math.sin(a) * hh * 1.1;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }

    default:
      ctx.ellipse(cx, 0, hw, hh, 0, 0, Math.PI * 2);
  }
}

/**
 * Draw a frame in the current transform, units = mm, origin = bridge centre.
 */
export function drawFrameMM(ctx, frame) {
  const { lensWidth: w, lensHeight: h, bridge, style, color, type, material } = frame;
  const t = THICKNESS[material] ?? 1.5;
  const centers = [-(bridge / 2 + w / 2), bridge / 2 + w / 2];

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Lenses
  centers.forEach((cx, i) => {
    const side = i === 0 ? -1 : 1;
    lensPath(ctx, style, cx, w, h, side);
    if (type === 'sunglasses') {
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, 'rgba(20,20,24,0.88)');
      g.addColorStop(1, 'rgba(40,40,48,0.62)');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(210,230,255,0.10)';
    }
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = style === 'browline' ? Math.max(0.8, t * 0.5) : t;
    ctx.stroke();

    // Glare streak
    ctx.save();
    lensPath(ctx, style, cx, w, h, side);
    ctx.clip();
    ctx.strokeStyle = type === 'sunglasses' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = w * 0.08;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.3, h * 0.1);
    ctx.lineTo(cx - w * 0.05, -h * 0.45);
    ctx.stroke();
    ctx.restore();

    // Browline: heavy top bar
    if (style === 'browline') {
      ctx.save();
      lensPath(ctx, style, cx, w, h, side);
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(cx - w / 2 - 2, -h / 2 - 2, w + 4, h * 0.32 + 2);
      ctx.restore();
    }
  });

  // Bridge
  const by = style === 'aviator' ? -h * 0.1 : -h * 0.2;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(t, 1.2);
  ctx.beginPath();
  ctx.moveTo(-bridge / 2 - 0.5, by);
  ctx.quadraticCurveTo(0, by - Math.min(6, bridge * 0.3), bridge / 2 + 0.5, by);
  ctx.stroke();
  if (style === 'aviator') {
    // double bar
    ctx.lineWidth = Math.max(t, 1.1);
    ctx.beginPath();
    ctx.moveTo(-bridge / 2 - 1, -h * 0.44);
    ctx.lineTo(bridge / 2 + 1, -h * 0.44);
    ctx.stroke();
  }

  // Endpieces / hinges going out to the temples
  const outerX = bridge / 2 + w;
  const ey = style === 'cat-eye' ? -h * 0.5 : -h * 0.3;
  ctx.lineWidth = Math.max(t, 1.4);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * (outerX - 1), ey);
    ctx.lineTo(s * (outerX + ENDPIECE_MM), ey - 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw a frame onto a face. pose: { x, y, angle, pxPerMm } in canvas pixels.
 */
export function drawFrameOnFace(ctx, frame, pose) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);
  ctx.scale(pose.pxPerMm, pose.pxPerMm);
  // Pupils usually sit a little above the vertical middle of the lens.
  ctx.translate(0, frame.lensHeight * 0.1);
  drawFrameMM(ctx, frame);
  ctx.restore();
}

const thumbCache = new Map();

/** Render a thumbnail data URL for a frame. */
export function frameThumb(frame, width = 240, height = 110) {
  const key = `${frame.id}:${width}x${height}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  const dpr = 2;
  const c = document.createElement('canvas');
  c.width = width * dpr;
  c.height = height * dpr;
  const ctx = c.getContext('2d');
  const tw = totalWidth(frame) + 6;
  const scale = Math.min((width * dpr) / tw, (height * dpr) / (frame.lensHeight * 1.6));
  ctx.translate((width * dpr) / 2, (height * dpr) / 2);
  ctx.scale(scale, scale);
  drawFrameMM(ctx, frame);
  const url = c.toDataURL('image/png');
  thumbCache.set(key, url);
  return url;
}
