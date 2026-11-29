/* The game's ghost (2026-11-29, drawn from zero; the user: "drop the animations and expressions from before"). Everything
   here comes from his two references, measured with a script:
     refs/stroke-less-ghosts.webp: row 1 the shape (a white dome, three round scallops, slate pill eyes, no outline, glow
       or shadow), row 2 where it looks (eyes left / right / up / down, the body leaning toward where it looks),
       row 3 moving (it bends; its two grey echoes became one soft trail, the user's choice);
     refs/ghost-on-board.png: its size on a tile (0.57 of the tile pitch wide, centred, no shadow).
   Nothing else moves: no floating, blinking, squash, mouths or symbols.
     drawGameGhost(ctx, x, y, unit, pose): (x, y) the ghost's centre on the canvas, unit pixels per ghost unit (the ghost
     is W = 1.08 units wide), pose from restPose(). */

/* size: W ghost units wide, RATIO times as tall (the reference's 156 / 138 px) */
export const W = 1.08;
const RATIO = 1.13;
const HT = W * RATIO;
/* the sides, top to hem, one smooth curve (the user, 2026-11-29: the reference's outline is one cohesive curve, not a
   head and straight sides): the half-width (fraction of the width) at height v (fraction of the height from the top)
   widens to its widest at 0.69, then curves in toward the hem. Two superellipse arcs meeting there with a vertical
   tangent, fitted to the reference's measured half-widths (within 0.0075 of the width at every height). */
const SIDE_TOP = { widest: 0.69, half: 0.495, n: 2.95, warp: 1.25 };
const SIDE_LOW = { depth: 0.34, n: 4 };
const SIDE_END = 0.92;
const halfWidth = (v) => (v <= SIDE_TOP.widest
  ? SIDE_TOP.half * Math.pow(1 - Math.pow(1 - Math.pow(v / SIDE_TOP.widest, SIDE_TOP.warp), SIDE_TOP.n), 1 / SIDE_TOP.n)
  : SIDE_TOP.half * Math.pow(1 - Math.pow((v - SIDE_TOP.widest) / SIDE_LOW.depth, SIDE_LOW.n), 1 / SIDE_LOW.n));
/* sampled more densely near the top, where it turns fastest */
const SIDE = Array.from({ length: 41 }, (_, i) => { const v = SIDE_END * Math.pow(i / 40, 1.8); return [v, halfWidth(v)]; });
/* the bottom edge, measured: [distance from the middle, height from the top], fractions; the cusps are at 0.18 */
const HEM_MID = [[0.0, 1.003], [0.02, 1.001], [0.04, 0.998], [0.06, 0.993], [0.08, 0.987], [0.1, 0.978], [0.12, 0.964],
  [0.14, 0.946], [0.16, 0.925]];
const HEM_OUT = [[0.2, 0.916], [0.22, 0.94], [0.24, 0.957], [0.26, 0.969], [0.28, 0.977], [0.3, 0.984], [0.32, 0.988],
  [0.34, 0.99], [0.36, 0.989], [0.38, 0.985], [0.4, 0.978], [0.42, 0.968], [0.44, 0.952], [0.46, 0.925]];
const CUSP = [0.18, 0.902];
/* the fill, top to bottom: white, opaque to the belly, then see-through toward the scallops: the reference's greys there
   (241, 222, 193, 178 over its background 22) are white at these opacities; in row 3 what is behind shows through the bottom */
const FILL = [[0, 1], [0.45, 1], [0.6, 0.94], [0.75, 0.86], [0.9, 0.73], [1.0, 0.67]];
/* the eyes at rest: centres 0.134 of the width from the middle at 0.394 of the height, each 0.10 wide and 0.19 tall;
   looking moves them 0.22 of the width sideways, 0.055 of the height up or 0.13 down (row 2) */
const EYE = { dx: 0.134, v: 0.394, w: 0.1, h: 0.19, side: 0.22, up: 0.055, down: 0.13, color: '#3c4456' };
/* the trail when moving (2026-11-29: row 3's two sharp grey echoes hurt the user's eyes, a double image the eye tries to
   focus; he chose one soft trail instead): a faint wisp behind it, the body swept back TRAIL.len widths while shrinking
   to TRAIL.end of its size, lit TRAIL.alpha next to the body and fading to nothing, blurred (no sharp copy anywhere) */
const TRAIL = { len: 1.0, end: 0.55, alpha: 0.3, blur: 0.12, steps: 24 };
/* the bend (rows 2 and 3): the head stays upright and the lower body trails behind, easing in from half the height and
   easing out at the hem (a smoothstep, so the sides stay one smooth curve: the user, 2026-11-29), lean * W back at the
   hem. Row 3 (moving) measures 0.109 * smoothstep at every height (within 0.005 of the width); row 2 (looking right)
   0.07. The side it faces pulls back a little more than the trailing side, most at three quarters of the
   height (0.022 of the width at lean 0.109, also easing in and out) */
const BEND_FROM = 0.5;
const NARROW = 0.2;
const smooth = (t) => t * t * (3 - 2 * t);

export function restPose() {
  /* lean: the bend toward where it faces (fraction of the width; 0.109 moving, 0.07 looking sideways);
     look: [x, y] in -1..1; echo: 0..1 while moving (the trail), dir: the way it moves */
  return { x: 0, y: 0, scale: 1, alpha: 1, lean: 0, look: [0, 0], echo: 0, dir: [1, 0] };
}

/* a smooth curve through points (Catmull-Rom, drawn as short lines) */
function curve(ctx, pts, first) {
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    for (let k = i || !first ? 1 : 0; k <= 6; k++) {
      const t = k / 6;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      const x = f(p0[0], p1[0], p2[0], p3[0]);
      const y = f(p0[1], p1[1], p2[1], p3[1]);
      if (first && i === 0 && k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
}

/* the silhouette in ghost units, centre (0, 0): one curve from cusp to cusp over the head, one for the middle scallop,
   so the cusps stay sharp */
const P = (u, v) => [u * W, (v - 0.5) * HT];
const OUTER = (() => {
  const a = [P(-CUSP[0], CUSP[1])];
  for (const [u, v] of HEM_OUT) a.push(P(-u, v));
  for (let i = SIDE.length - 1; i > 0; i--) a.push(P(-SIDE[i][1], SIDE[i][0]));
  for (const [v, w] of SIDE) a.push(P(w, v));
  for (let i = HEM_OUT.length - 1; i >= 0; i--) a.push(P(HEM_OUT[i][0], HEM_OUT[i][1]));
  a.push(P(CUSP[0], CUSP[1]));
  return a;
})();
const MIDDLE = (() => {
  const b = [P(CUSP[0], CUSP[1])];
  for (let i = HEM_MID.length - 1; i > 0; i--) b.push(P(HEM_MID[i][0], HEM_MID[i][1]));
  for (const [u, v] of HEM_MID) b.push(P(-u, v));
  b.push(P(-CUSP[0], CUSP[1]));
  return b;
})();
function outline(ctx, lean) {
  const bend = (pts) => (lean ? pts.map(([x, y]) => {
    const t = Math.max(0, Math.min(1, (y / HT + 0.5 - BEND_FROM) / (1 - BEND_FROM)));
    const n = Math.sin(Math.PI * t);
    return [x - lean * W * smooth(t) - lean * NARROW * n * n * x * 2, y];
  }) : pts);
  ctx.beginPath();
  curve(ctx, bend(OUTER), true);
  curve(ctx, bend(MIDDLE), false);
  ctx.closePath();
}
function fillBody(ctx, lean) {
  const g = ctx.createLinearGradient(0, -HT / 2, 0, HT / 2);
  for (const [v, a] of FILL) g.addColorStop(v, `rgba(255, 255, 255, ${a})`);
  ctx.fillStyle = g;
  outline(ctx, lean);
  ctx.fill();
}

function pill(ctx, cx, cy, w, h) {
  const r = w / 2;
  ctx.beginPath();
  ctx.arc(cx, cy - h / 2 + r, r, Math.PI, 0);
  ctx.arc(cx, cy + h / 2 - r, r, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
}

let maskCanvas = null;
let trailCanvas = null;
export function drawGameGhost(ctx, x, y, unit, pose) {
  if (pose.alpha <= 0.001) return;
  const k = unit * pose.scale;
  if (pose.echo > 0.01) {
    const sc = ctx.getTransform().a || 1;
    const reach = TRAIL.len * pose.echo * W;
    const px = Math.ceil(2 * (reach + 0.9 * W) * k * sc);
    if (!maskCanvas) { maskCanvas = document.createElement('canvas'); trailCanvas = document.createElement('canvas'); }
    for (const cv of [maskCanvas, trailCanvas]) if (cv.width !== px) { cv.width = px; cv.height = px; }
    /* 1. the swept shape, opaque */
    const m = maskCanvas.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, px, px);
    m.setTransform(k * sc, 0, 0, k * sc, px / 2, px / 2);
    m.fillStyle = '#fff';
    for (let i = 0; i <= TRAIL.steps; i++) {
      const f = i / TRAIL.steps;
      const d = f * reach;
      const z = 1 - (1 - TRAIL.end) * f;
      m.save();
      m.translate(-pose.dir[0] * d, -pose.dir[1] * d);
      m.scale(z, z);
      outline(m, pose.lean);
      m.fill();
      m.restore();
    }
    /* 2. lit by one fade along the way it moves: nothing from the body's front edge to its middle (no glow around it),
       TRAIL.alpha at its back edge, nothing at the far end */
    m.globalCompositeOperation = 'source-in';
    const [dx, dy] = pose.dir;
    const L = reach + W;
    const g = m.createLinearGradient(dx * 0.5 * W, dy * 0.5 * W, -dx * (L - 0.5 * W), -dy * (L - 0.5 * W));
    g.addColorStop(0, 'rgba(255, 255, 255, 0)');
    g.addColorStop(0.5 * W / L, 'rgba(255, 255, 255, 0)');
    g.addColorStop(W / L, `rgba(255, 255, 255, ${TRAIL.alpha * pose.echo})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    m.fillStyle = g;
    m.fillRect(-px, -px, 2 * px, 2 * px);
    /* 3. blurred: the shape is drawn far outside the canvas and only its blurred shadow lands on it (Safari has no
       canvas blur filter) */
    const t = trailCanvas.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, px, px);
    const far = px * 2;
    t.shadowOffsetX = far;
    t.shadowBlur = TRAIL.blur * W * k * sc;
    t.shadowColor = '#fff';
    t.drawImage(maskCanvas, -far, 0);
    /* nothing of it inside the body */
    t.shadowColor = 'transparent';
    t.setTransform(k * sc, 0, 0, k * sc, px / 2, px / 2);
    t.globalCompositeOperation = 'destination-out';
    outline(t, pose.lean);
    t.fill();
    t.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha *= pose.alpha;
    const s = px / sc;
    ctx.drawImage(trailCanvas, x + pose.x * unit - s / 2, y + pose.y * unit - s / 2, s, s);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit, unit);
  ctx.translate(pose.x, pose.y);
  ctx.scale(pose.scale, pose.scale);
  ctx.globalAlpha *= pose.alpha;
  /* the body */
  fillBody(ctx, pose.lean);
  /* the eyes (above the bend: they never move with it) */
  const [lx, ly] = pose.look;
  const ey = (EYE.v - 0.5 + (ly < 0 ? EYE.up * ly : EYE.down * ly)) * HT;
  ctx.fillStyle = EYE.color;
  for (const side of [-1, 1]) pill(ctx, (side * EYE.dx + EYE.side * lx) * W, ey, EYE.w * W, EYE.h * HT);
  ctx.restore();
}
