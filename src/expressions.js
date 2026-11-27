// The expressions of the sheet. Each one loops over `period` seconds; pose(t, p) changes the neutral pose p
// for the time t in [0, period). Each loop starts and ends at the neutral pose, or is periodic, so it does not jump.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const win = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
const blink = (t, ...at) => at.reduce((o, s) => Math.min(o, clamp(Math.abs(t - s) / 0.08, 0, 1)), 1);
const back = (x) => { const c = 1.70158; x = clamp(x, 0, 1) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };
const decay = (t, f, d) => (t < 0 ? 0 : Math.exp(-d * t) * Math.sin(TAU * f * t));
const spring = (t, f, d) => (t < 0 ? 0 : 1 - Math.exp(-d * t) * Math.cos(TAU * f * t));
const HEM = 0.65;

export const EXPRESSIONS = [
  {
    id: 'idle', name: 'Idle', note: 'floats, blinks, glances aside', period: 4,
    pose(t, p) {
      const w = win(t, 1.4, 1.65, 2.6, 2.85);
      p.eyes.lx = 0.6 * w;
      p.eyes.ly = 0.2 * w;
      p.eyes.open = blink(t, 0.8, 3.5);
    },
  },
  {
    id: 'look', name: 'Look around', note: 'left, right, up', period: 5,
    pose(t, p) {
      const lx = -win(t, 0.3, 0.55, 1.3, 1.55) + win(t, 1.55, 1.8, 2.7, 2.95);
      const up = win(t, 3.1, 3.35, 4.3, 4.6);
      p.eyes.lx = lx;
      p.eyes.ly = -up;
      p.lean = lx * 0.07;
      p.rot = lx * 0.04;
      p.x = lx * 0.03;
      p.sy = 1 + up * 0.03;
      p.sx = 1 - up * 0.02;
      p.eyes.open = blink(t, 2.2);
    },
  },
  {
    id: 'happy', name: 'Happy', note: 'two little hops', period: 2.4,
    pose(t, p) {
      p.eyes.type = 'happy';
      p.mouth = { type: 'smile' };
      p.ay = HEM;
      p.hemAmp = 1.4;
      p.hemSpeed = 1.6;
      for (const t0 of [0.15, 0.85]) {
        const k = (t - t0) / 0.5;
        if (k > 0 && k < 1) {
          p.y -= 0.16 * Math.sin(Math.PI * k);
          p.sy += 0.07 * Math.sin(Math.PI * k);
          p.arms = Math.max(p.arms, Math.sin(Math.PI * k));
          p.sx -= 0.05 * Math.sin(Math.PI * k);
        }
        const sq = Math.abs(decay(t - t0 - 0.5, 2.5, 7)) * 0.12;
        p.sy -= sq;
        p.sx += sq * 0.8;
      }
    },
  },
  {
    id: 'surprised', name: 'Surprised', note: 'a jolt, big eyes, "!"', period: 3.2,
    pose(t, p) {
      const k = t - 0.5;
      const w = win(t, 0.5, 0.58, 2.2, 2.7);
      p.y = -0.2 * win(t, 0.5, 0.62, 1.6, 2.4);
      p.sy = 1 + 0.25 * decay(k, 2.2, 5);
      p.sx = 1 - 0.18 * decay(k, 2.2, 5);
      p.hemAmp = 1 + 0.8 * Math.abs(decay(k, 1.5, 3));
      p.eyes.size = 1 + 0.45 * w;
      p.eyes.tall = 1 - 0.25 * w;
      p.arms = w;
      p.mouth = w > 0.1 ? { type: 'o', size: w } : null;
      const s = back((t - 0.55) / 0.25) * (1 - smooth(2.2, 2.6, t));
      if (s > 0.01) p.symbols.push({ type: '!', x: 0.45, y: -0.85, s, rot: 0.15 });
    },
  },
  {
    id: 'confused', name: 'Confused', note: 'tilts, one eye smaller, "?"', period: 4.2,
    pose(t, p) {
      const w = win(t, 0.3, 0.7, 3.3, 3.8);
      p.rot = 0.17 * w;
      p.lean = -0.04 * w;
      p.eyes.sizeL = 1 + 0.18 * w;
      p.eyes.sizeR = 1 - 0.22 * w;
      p.eyes.coverR = 0.15 * w;
      p.eyes.lx = 0.35 * w;
      p.eyes.ly = -0.5 * w;
      p.eyes.open = blink(t, 2.3);
      p.mouth = w > 0.1 ? { type: 'flat' } : null;
      const a = win(t, 0.6, 0.9, 3.2, 3.6);
      if (a > 0.01) {
        p.symbols.push({ type: '?', x: 0.5, y: -0.8 + Math.sin(t * 3) * 0.03, s: back((t - 0.6) / 0.3), a, rot: 0.2 + Math.sin(t * 2) * 0.1 });
      }
    },
  },
  {
    id: 'sad', name: 'Sad', note: 'droops, looks down, sighs', period: 4.5,
    pose(t, p) {
      const w = win(t, 0.2, 0.9, 3.6, 4.4);
      const sigh = win(t, 1.9, 2.3, 2.4, 3.1);
      p.ay = HEM;
      p.y = 0.07 * w - 0.03 * sigh;
      p.float = 1 - 0.5 * w;
      p.sx = 1 + 0.03 * w;
      p.sy = 1 - 0.04 * w + 0.04 * sigh;
      p.hemSpeed = 1 - 0.6 * w;
      p.hemAmp = 1 - 0.3 * w;
      p.eyes.lidL = p.eyes.lidR = -0.5 * w;
      p.eyes.coverL = p.eyes.coverR = 0.18 * w;
      p.eyes.ly = 0.6 * w;
      p.eyes.lx = -0.15 * w;
      p.eyes.open = blink(t, 1.3);
      p.mouth = w > 0.1 ? { type: 'frown' } : null;
    },
  },
  {
    id: 'scared', name: 'Scared', note: 'trembles, shrinks, sweat drop', period: 3,
    pose(t, p) {
      const w = win(t, 0.15, 0.35, 2.5, 2.9);
      p.x = Math.sin(t * 55) * 0.012 * w;
      p.ay = HEM;
      p.sx = 1 - 0.08 * w;
      p.sy = 1 + 0.03 * w;
      p.y = 0.04 * w;
      p.lean = -0.05 * w;
      p.hemSpeed = 1 + 1.5 * w;
      p.hemAmp = 1 - 0.2 * w;
      p.eyes.size = 1 - 0.25 * w;
      p.eyes.tall = 1 + 0.2 * w;
      p.eyes.lx = w * (-0.7 + 1.4 * smooth(1.2, 1.35, t));
      p.mouth = w > 0.1 ? { type: 'wavy' } : null;
      const a = win(t, 0.4, 0.6, 1.9, 2.4);
      if (a > 0.01) {
        const k = smooth(0.4, 2.2, t);
        p.symbols.push({ type: 'drop', x: 0.42 + 0.04 * k, y: -0.55 + 0.3 * k, a, s: 1 });
      }
    },
  },
  {
    id: 'sleepy', name: 'Sleepy', note: 'eyes close, nods, wakes with a start', period: 6,
    pose(t, p) {
      const awake = win(t, 3.3, 3.4, 3.9, 4.9);
      const nod = win(t, 2.2, 2.7, 3.3, 3.4);
      const cover = 0.45 + 0.42 * smooth(0.3, 2.2, t);
      const c = cover * (1 - awake) + 0.05 * awake;
      p.eyes.coverL = p.eyes.coverR = c * (1 - smooth(5.4, 6, t)) + 0.45 * smooth(5.4, 6, t);
      p.ay = HEM;
      p.y = 0.06 * nod - 0.08 * Math.abs(decay(t - 3.35, 2, 5));
      p.sy = 1 - 0.05 * nod + 0.1 * Math.max(0, decay(t - 3.35, 2, 5));
      p.float = 0.6;
      p.hemSpeed = 0.5;
      p.mouth = { type: 'o', size: 0.5 };
      const zz = 1 - win(t, 3.3, 3.4, 4.4, 5.2);
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.5 + i / 3) % 1;
        p.symbols.push({ type: 'z', x: 0.35 + k * 0.25 + Math.sin(k * 6) * 0.03, y: -0.55 - k * 0.5, s: 0.6 + k * 0.7, a: Math.sin(Math.PI * k) * zz });
      }
    },
  },
  {
    id: 'determined', name: 'Determined', note: 'brows down, crouches, huffs', period: 3.2,
    pose(t, p) {
      const w = win(t, 0.2, 0.5, 2.7, 3.1);
      const huff = decay(t - 1.4, 2.5, 6);
      p.eyes.lidL = p.eyes.lidR = 0.55 * w;
      p.eyes.coverL = p.eyes.coverR = 0.2 * w;
      p.ay = HEM;
      p.sy = 1 - 0.07 * w + 0.12 * huff;
      p.sx = 1 + 0.05 * w - 0.08 * huff;
      p.lean = 0.05 * w;
      p.mouth = w > 0.1 ? { type: 'flat' } : null;
      const a = win(t, 1.4, 1.5, 1.8, 2.3);
      if (a > 0.01) {
        const k = smooth(1.4, 2.3, t);
        p.symbols.push({ type: 'puff', x: 0.48 + 0.1 * k, y: -0.35 - 0.12 * k, a, s: 1 + k });
        p.symbols.push({ type: 'puff', x: -0.48 - 0.1 * k, y: -0.35 - 0.12 * k, a, s: -(1 + k) });
      }
    },
  },
  {
    id: 'dizzy', name: 'Dizzy', note: 'spiral eyes, wobbles, stars', period: 3,
    pose(t, p) {
      const a = TAU * t / 1.5;
      p.rot = 0.12 * Math.sin(a);
      p.x = 0.04 * Math.cos(a);
      p.lean = 0.05 * Math.sin(a);
      p.hemSpeed = 1.2;
      p.eyes.type = 'spiral';
      p.mouth = { type: 'wavy' };
      for (let i = 0; i < 3; i++) {
        const b = a + i * TAU / 3;
        const d = Math.sin(b);
        p.symbols.push({ type: 'star', x: Math.cos(b) * 0.35, y: -0.82 + d * 0.07, s: 0.8 + 0.3 * d, a: 0.55 + 0.45 * d });
      }
    },
  },
  {
    id: 'no', name: 'No', note: 'shakes its head (a move that is not allowed)', period: 2.6,
    pose(t, p) {
      const k = t - 0.3;
      const e = k > 0 ? Math.exp(-2.5 * k) : 0;
      const osc = Math.sin(TAU * 3.2 * k) * e;
      const lag = k > 0.05 ? Math.sin(TAU * 3.2 * (k - 0.05)) * Math.exp(-2.5 * (k - 0.05)) : 0;
      p.x = 0.06 * osc;
      p.rot = -0.1 * osc;
      p.lean = -0.05 * osc;
      p.trail = 0.05 * lag;
      const w = win(t, 0.2, 0.4, 1.6, 2.2);
      p.eyes.lidL = p.eyes.lidR = 0.35 * w;
      p.eyes.coverL = p.eyes.coverR = 0.1 * w;
      p.eyes.lx = -0.4 * osc;
      p.mouth = w > 0.1 ? { type: 'frown' } : null;
    },
  },
  {
    id: 'possess', name: 'Possess', note: 'dives into the box, the box gets its eyes, pops out', period: 4.4,
    pose(t, p) {
      p.shadow = 0;
      p.ay = HEM;
      if (t < 0.8) {
        const c = win(t, 0, 0.3, 0.35, 0.45);
        const d = smooth(0.4, 0.75, t);
        p.sy = 1 - 0.18 * c + 0.5 * Math.sin(Math.PI * d);
        p.sx = 1 + 0.14 * c - 0.4 * Math.sin(Math.PI * d);
        p.scale = 1 - 0.85 * d;
        p.y = -0.12 + 0.87 * d;
        p.alpha = 1 - smooth(0.6, 0.78, t);
        p.eyes.open = 1 - 0.7 * c;
      } else if (t < 2.9) {
        p.alpha = 0;
      } else {
        const k = t - 2.9;
        p.alpha = smooth(2.9, 3.0, t);
        p.scale = 0.2 + 0.8 * spring(k, 1.6, 5);
        p.y = -0.12 + 0.87 * (1 - smooth(2.9, 3.15, t));
        p.sy = 1 + 0.3 * decay(k, 1.8, 4);
        p.sx = 1 - 0.2 * decay(k, 1.8, 4);
      }
      const on = win(t, 0.75, 0.85, 2.8, 2.9);
      let cy = 1.0;
      for (const t0 of [1.4, 2.1]) {
        const k = (t - t0) / 0.35;
        if (k > 0 && k < 1) cy -= 0.08 * Math.sin(Math.PI * k);
      }
      const j = decay(t - 0.78, 3, 6) + decay(t - 2.9, 3, 6) * 0.6;
      const rot = 0.04 * decay(t - 1.75, 2, 4);
      p.symbols.push({
        type: 'cube', fixed: true, x: 0, y: cy, rot, sx: 1 + 0.12 * j, sy: 1 - 0.15 * j,
        eyes: on, lx: -win(t, 1.0, 1.15, 1.6, 1.75) + win(t, 2.2, 2.35, 2.6, 2.75), open: blink(t, 1.9),
      });
    },
  },
];
