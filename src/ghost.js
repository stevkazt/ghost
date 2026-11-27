// Draws the ghost with the 2D canvas. Everything is in "ghost units": the body is about 1 wide and 1.3 tall,
// its centre at (0, 0), y grows downwards. A pose (see neutralPose) says how it is squashed, tilted, where it looks.

export const DEFAULTS = {
  size: 1,
  width: 1,
  height: 1.4,
  flare: 0.14,
  hemWaves: 3,
  hemAmp: 0.06,
  hemSharp: 0.3,
  hemSpeed: 1,
  wobble: 1,
  folds: 3,
  bodyTone: 0.96,
  foldTone: 0.8,
  shadeTone: 0.66,
  outlineW: 0.025,
  outlineTone: 0.08,
  lineTone: 0.9,
  lineW: 0.03,
  eyeSize: 1.2,
  eyeGap: 0.2,
  eyeY: 0.02,
  eyeTall: 1.4,
  floatH: 0.05,
  floatSpeed: 0.5,
  glow: 0.1,
  mouths: false,
};

export function neutralPose() {
  return {
    x: 0, y: 0, sx: 1, sy: 1, ay: 0, rot: 0, scale: 1, alpha: 1,
    lean: 0, trail: 0, float: 1, hemSpeed: 1, hemAmp: 1, wobble: 1, shadow: 1, arms: 0,
    eyes: { type: 'oval', lx: 0, ly: 0, open: 1, size: 1, sizeL: 1, sizeR: 1, tall: 1,
      lidL: 0, lidR: 0, coverL: 0, coverR: 0, lowL: 0, lowR: 0 },
    mouth: null,
    symbols: [],
  };
}

const TAU = Math.PI * 2;
const grey = (v, a = 1) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgba(${c},${c},${c},${a})`; };
const mix = (a, b, k) => a + (b - a) * k;

function frame(set, pose, time) {
  const R = set.width * 0.5;
  const H = set.height;
  const top = -H / 2;
  const hemY = H / 2;
  const cy = top + R;
  const ph = time * TAU * 0.5 * set.hemSpeed * pose.hemSpeed;
  const amp = set.hemAmp * pose.hemAmp;
  /* shape 'blob' (the game's round ghost, 2026-11-27): the sides bulge a little at the belly and round in at the hem */
  const sideX = set.shape === 'blob'
    ? (u) => R * (1 + 0.09 * Math.sin(Math.PI * 0.85 * u)) - R * 0.1 * Math.pow(u, 5)
    : (u) => R + set.flare * R * u * u;
  const bodyU = (y) => Math.max(0, Math.min(1, (y - cy) / (hemY - cy)));
  const shift = (x, y) => {
    const u = bodyU(y);
    const lean = pose.lean * (hemY - y) / (hemY - top);
    const trail = pose.trail * u * u;
    const wob = set.wobble * pose.wobble * 0.012 * Math.sin(time * 2.3 + y * 5 + x * 3) * u;
    return x + lean + trail + wob;
  };
  const wave = (s) => {
    const th = Math.PI * set.hemWaves * s + ph / 2;
    const sn = Math.sin(th);
    return amp * mix(sn * sn, Math.abs(sn), set.hemSharp);
  };
  return { R, H, top, hemY, cy, sideX, bodyU, shift, wave };
}

/* the blob's nub arms: a small rounded lump on each side of the belly, hanging out and down at rest, up when arms = 1;
   fn fills or strokes each */
function eachArm(ctx, f, pose, fn) {
  const u = 0.3;
  const ya = f.cy + u * (f.hemY - f.cy);
  const xa = f.sideX(u) - 0.04;
  const up = Math.max(-0.3, Math.min(1.2, pose.arms || 0));
  for (const side of [-1, 1]) {
    const th = 1.0 - 1.9 * up;
    const cx = side * (xa + Math.cos(th) * 0.06);
    const cy = ya + Math.sin(th) * 0.06;
    ctx.beginPath();
    ctx.ellipse(f.shift(cx, cy), cy, 0.1, 0.065, side * th, 0, Math.PI * 2);
    fn();
  }
}

function bodyPath(ctx, f) {
  const pts = [];
  const N = 18;
  for (let i = N; i >= 0; i--) {
    const u = i / N;
    pts.push([-f.sideX(u), f.cy + u * (f.hemY - f.cy)]);
  }
  for (let i = 1; i < 28; i++) {
    const a = Math.PI + Math.PI * i / 28;
    pts.push([f.R * Math.cos(a), f.cy + f.R * Math.sin(a)]);
  }
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    pts.push([f.sideX(u), f.cy + u * (f.hemY - f.cy)]);
  }
  const xe = f.sideX(1);
  const M = 60;
  for (let i = 0; i <= M; i++) {
    const s = 1 - i / M;
    pts.push([mix(-xe, xe, s), f.hemY + f.wave(s)]);
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const X = f.shift(x, y);
    if (i) ctx.lineTo(X, y); else ctx.moveTo(X, y);
  });
  ctx.closePath();
}

const FOLDS = [
  { tx: 0.02, ty: 0.1, bx: 0.02, w: 0.07 },
  { tx: -0.2, ty: 0.05, bx: -0.3, w: 0.06 },
  { tx: 0.22, ty: 0.0, bx: 0.33, w: 0.055 },
];

function foldPath(ctx, f, fold, W) {
  const N = 14;
  const yb = f.hemY + 0.15;
  const left = [];
  const right = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const y = mix(fold.ty, yb, u);
    const xc = mix(fold.tx, fold.bx, u) * W;
    const w = fold.w * W * Math.pow(u, 0.9);
    left.push([f.shift(xc - w, y), y]);
    right.push([f.shift(xc + w, y), y]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  left.forEach(([x, y]) => ctx.lineTo(x, y));
  right.reverse().forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
}

function shadePath(ctx, f, side, band0, band1) {
  const N = 18;
  const outer = [];
  const inner = [];
  for (let i = 0; i <= N + 2; i++) {
    const u = i / N;
    const y = f.cy - 0.1 + u * (f.hemY - f.cy + 0.1);
    const x = side * (f.sideX(Math.min(u, 1)) + 0.05);
    const b = mix(band0, band1, Math.min(u, 1));
    outer.push([f.shift(x, y), y]);
    inner.push([f.shift(x - side * (b + 0.05), y), y]);
  }
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  inner.reverse().forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
}

function eye(ctx, cx, cy, ew, eh, o) {
  ctx.fillStyle = o.eyeColor;
  ctx.strokeStyle = o.eyeColor;
  ctx.lineCap = 'round';
  if (o.type === 'happy') {
    ctx.lineWidth = ew * 0.55;
    ctx.beginPath();
    ctx.arc(cx, cy + ew * 0.6, ew * 1.05, Math.PI * 1.17, Math.PI * 1.83);
    ctx.stroke();
    return;
  }
  if (o.type === 'closed') {
    ctx.lineWidth = ew * 0.45;
    ctx.beginPath();
    ctx.arc(cx, cy - ew * 0.5, ew * 0.95, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    return;
  }
  if (o.type === 'x') {
    ctx.lineWidth = ew * 0.45;
    const r = ew * 0.85;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
    return;
  }
  if (o.type === 'spiral') {
    ctx.lineWidth = ew * 0.3;
    ctx.beginPath();
    const turns = 2.2;
    const spin = o.time * 7 * o.side;
    for (let i = 0; i <= 60; i++) {
      const k = i / 60;
      const a = spin + k * turns * TAU * o.side;
      const r = ew * 1.15 * k;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * (eh / ew) * 0.75;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    return;
  }
  const h = Math.max(eh * o.open, ew * 0.14);
  ctx.save();
  if (o.cover > 0 || o.lid !== 0) {
    const y0 = cy - h + o.cover * 2 * h;
    const k = Math.tan(o.lid) * o.side;
    const xa = cx - ew * 2;
    const xb = cx + ew * 2;
    ctx.beginPath();
    ctx.moveTo(xa, y0 + k * (xa - cx));
    ctx.lineTo(xb, y0 + k * (xb - cx));
    ctx.lineTo(xb, cy + h * 3);
    ctx.lineTo(xa, cy + h * 3);
    ctx.closePath();
    ctx.clip();
  }
  if (o.low > 0) {
    const y1 = cy + h - o.low * 2 * h;
    ctx.beginPath();
    ctx.rect(cx - ew * 3, cy - h * 3, ew * 6, h * 6);
    ctx.ellipse(cx, y1 + h * 1.3, ew * 1.7, h * 1.3, 0, 0, TAU);
    ctx.clip('evenodd');
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, ew, h, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function mouth(ctx, m, x, y, color, lw) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const s = m.size ?? 1;
  const w = 0.045 * s;
  ctx.beginPath();
  if (m.type === 'o') {
    ctx.ellipse(x, y + 0.01, w * 0.7, w * 0.9, 0, 0, TAU);
    ctx.fill();
    return;
  }
  if (m.type === 'smile') ctx.arc(x, y - w * 0.6, w, Math.PI * 0.2, Math.PI * 0.8);
  else if (m.type === 'frown') ctx.arc(x, y + w * 1.1, w, Math.PI * 1.2, Math.PI * 1.8);
  else if (m.type === 'flat') { ctx.moveTo(x - w * 0.8, y); ctx.lineTo(x + w * 0.8, y); }
  else if (m.type === 'wavy') {
    for (let i = 0; i <= 12; i++) {
      const k = i / 12;
      const X = x - w * 1.2 + k * w * 2.4;
      const Y = y + Math.sin(k * TAU * 2) * w * 0.25;
      if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
  }
  ctx.stroke();
}

const FONT = 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif';

function symbol(ctx, s, color, dim, time) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rot || 0);
  const k = s.s ?? 1;
  ctx.scale(k, k);
  ctx.globalAlpha *= s.a ?? 1;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (s.type === '?' || s.type === '!' || s.type === 'z') {
    const px = s.type === 'z' ? 0.18 : 0.3;
    ctx.font = `800 ${px}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.type === 'z' ? 'z' : s.type, 0, 0);
  } else if (s.type === 'drop') {
    const r = 0.045;
    ctx.beginPath();
    ctx.moveTo(0, -r * 2.4);
    ctx.bezierCurveTo(r * 0.4, -r * 1.4, r * 1.1, -r * 0.6, r, 0);
    ctx.arc(0, 0, r, 0, Math.PI);
    ctx.bezierCurveTo(-r * 1.1, -r * 0.6, -r * 0.4, -r * 1.4, 0, -r * 2.4);
    ctx.fill();
  } else if (s.type === 'star') {
    const r = 0.06;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2;
      const rr = i % 2 ? r * 0.35 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  } else if (s.type === 'puff') {
    ctx.beginPath();
    ctx.arc(0, 0, 0.035, 0, TAU);
    ctx.arc(0.05, -0.03, 0.025, 0, TAU);
    ctx.arc(0.09, -0.07, 0.016, 0, TAU);
    ctx.fill();
  } else if (s.type === 'cube') {
    const h = 0.17;
    ctx.scale(s.sx ?? 1, s.sy ?? 1);
    ctx.fillStyle = dim;
    ctx.lineWidth = 0.022;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.rect(-h, -h * 2, h * 2, h * 2);
    ctx.fill();
    ctx.stroke();
    if (s.eyes > 0) {
      ctx.globalAlpha *= s.eyes;
      const ew = 0.03;
      const eh = Math.max(0.045 * (s.open ?? 1), 0.006);
      ctx.fillStyle = color;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * 0.055 + (s.lx || 0) * 0.04, -h + (s.ly || 0) * 0.03, ew, eh, 0, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// style: 'solid' or 'outline'. (x, y): where the ghost's centre goes on the canvas, unit: pixels per ghost unit.
export function drawGhost(ctx, x, y, unit, pose, style, set, time) {
  const f = frame(set, pose, time);
  const solid = style === 'solid';
  const fy = -set.floatH * pose.float * Math.sin(time * TAU * set.floatSpeed);
  const bg = '#000';
  const face = solid ? grey(set.bodyTone) : bg;
  const ink = solid ? grey(set.outlineTone) : grey(set.lineTone);
  const symColor = grey(solid ? set.bodyTone : set.lineTone);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit * set.size, unit * set.size);

  const lift = -(pose.y + fy);
  const g = set.glow * pose.shadow * pose.alpha * Math.max(0.3, Math.min(1.3, 1 - lift * 1.5));
  if (g > 0.001) {
    const floorY = f.hemY + 0.3;
    const rx = 0.45 * set.width * Math.max(0.5, Math.min(1.2, 1 - lift));
    ctx.save();
    ctx.translate(pose.x, floorY);
    ctx.scale(rx, 0.07);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, grey(1, g));
    gr.addColorStop(1, grey(1, 0));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(pose.x, pose.y + fy);
  ctx.rotate(pose.rot);
  ctx.translate(0, pose.ay);
  ctx.scale(pose.sx * pose.scale, pose.sy * pose.scale);
  ctx.translate(0, -pose.ay);
  ctx.globalAlpha = pose.alpha;
  ctx.lineJoin = 'round';

  const part = set.part || 'all';
  const arms = set.shape === 'blob';
  if (pose.alpha > 0.001 && part === 'rim') {
    /* only the outline of the whole silhouette (body and arms as one): stroke them all, then cut out their insides */
    ctx.lineWidth = set.rimW * 2;
    ctx.strokeStyle = grey(set.rimTone ?? 1);
    bodyPath(ctx, f);
    ctx.stroke();
    if (arms) eachArm(ctx, f, pose, () => ctx.stroke());
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    bodyPath(ctx, f);
    ctx.fill();
    if (arms) eachArm(ctx, f, pose, () => ctx.fill());
    ctx.globalCompositeOperation = 'source-over';
  } else if (pose.alpha > 0.001) {
    /* part 'body': the filled silhouette only; 'face': the eyes, mouth and symbols only (the game tints the body between) */
    if (part !== 'face') {
    ctx.fillStyle = face;
    if (arms) eachArm(ctx, f, pose, () => ctx.fill());
    bodyPath(ctx, f);
    ctx.fillStyle = face;
    ctx.fill();
    if (solid && !set.noShade) {
      ctx.save();
      bodyPath(ctx, f);
      ctx.clip();
      ctx.fillStyle = grey(set.shadeTone);
      shadePath(ctx, f, 1, 0.03, 0.13);
      ctx.fill();
      ctx.fillStyle = grey(mix(set.bodyTone, set.foldTone, 0.5));
      shadePath(ctx, f, -1, 0.0, 0.06);
      ctx.fill();
      ctx.fillStyle = grey(set.foldTone);
      const order = set.folds >= 3 ? [1, 0, 2] : set.folds === 2 ? [1, 2] : set.folds === 1 ? [0] : [];
      for (const i of order) {
        foldPath(ctx, f, FOLDS[i], set.width);
        ctx.fill();
      }
      ctx.restore();
    }
    }
    const lw = part !== 'all' ? 0 : solid ? set.outlineW : set.lineW;
    if (lw > 0.001) {
      bodyPath(ctx, f);
      ctx.lineWidth = lw;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }

    if (part !== 'body') {
    const e = pose.eyes;
    const ew = 0.065 * set.eyeSize * e.size;
    const eh = ew * set.eyeTall * e.tall;
    const ey = f.cy + set.eyeY + e.ly * 0.05;
    const gap = Math.max(set.eyeGap * set.width / 2, ew * Math.max(e.sizeL, e.sizeR) * 1.2);
    const eyeColor = solid ? grey(set.eyeTone ?? set.outlineTone) : grey(set.lineTone);
    for (const side of [-1, 1]) {
      const L = side < 0;
      const sz = L ? e.sizeL : e.sizeR;
      const ex = f.shift(side * gap + e.lx * 0.06, ey);
      eye(ctx, ex, ey, ew * sz, eh * sz, {
        type: e.type, open: e.open, side: L ? 1 : -1, time,
        lid: L ? e.lidL : e.lidR, cover: L ? e.coverL : e.coverR, low: L ? e.lowL : e.lowR,
        eyeColor, faceColor: face,
      });
    }
    if (set.mouths && pose.mouth) {
      const my = ey + 0.15 + e.ly * 0.01;
      mouth(ctx, pose.mouth, f.shift(e.lx * 0.03, my), my, eyeColor, 0.022);
    }
    }
  }
  ctx.restore();

  const dim = solid ? '#161616' : '#000';
  for (const s of part === 'rim' || part === 'body' ? [] : pose.symbols) {
    ctx.save();
    if (!s.fixed) ctx.translate(pose.x, pose.y + fy * 0.6 - (set.height - 1.3) / 2);
    symbol(ctx, s, symColor, dim, time);
    ctx.restore();
  }
  ctx.restore();
}
