// The expression sheet: one card per expression (solid and outline ghosts side by side), a full-screen view
// on tap, and a settings menu. Settings are kept in this browser (localStorage).
// For Claude's screenshots only (the user never edits the URL): ?t=<seconds> freezes the time, ?focus=<id>, ?menu=1.
import { DEFAULTS, neutralPose, drawGhost } from './ghost.js';
import { EXPRESSIONS } from './expressions.js';

const status = document.getElementById('status');
status.textContent = 'Building the sheet…';

const KEY = 'ghost.sheet.v1';
const VIEW = { style: 'both', speed: 1 };
const set = { ...DEFAULTS, ...VIEW };
try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* no storage: defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) { /* ignore */ } };

const query = new URLSearchParams(location.search);
const frozen = query.has('t') ? parseFloat(query.get('t')) : null;
let paused = false;
let animTime = frozen ?? 0;

const SLIDERS = [
  ['View', [
    ['speed', 'Animation speed', 0.1, 2, 0.05],
  ]],
  ['Body', [
    ['size', 'Size', 0.6, 1.4, 0.05],
    ['width', 'Width', 0.7, 1.3, 0.01],
    ['height', 'Height', 1.0, 1.7, 0.01],
    ['flare', 'Hem flare', 0, 0.4, 0.01],
    ['hemWaves', 'Hem waves', 1, 6, 1],
    ['hemAmp', 'Hem wave height', 0, 0.15, 0.005],
    ['hemSharp', 'Hem wave sharpness', 0, 1, 0.05],
    ['hemSpeed', 'Hem wave speed', 0, 3, 0.05],
    ['wobble', 'Cloth wobble', 0, 3, 0.05],
    ['floatH', 'Float height', 0, 0.15, 0.005],
    ['floatSpeed', 'Float speed (per s)', 0.1, 1.5, 0.05],
    ['glow', 'Glow under it', 0, 0.4, 0.01],
  ]],
  ['Eyes', [
    ['eyeSize', 'Eye size', 0.5, 2, 0.05],
    ['eyeTall', 'Eye height / width', 0.8, 2.2, 0.05],
    ['eyeGap', 'Eye spacing', 0.08, 0.5, 0.01],
    ['eyeY', 'Eye height on face', -0.15, 0.25, 0.01],
  ]],
  ['Solid ghost', [
    ['folds', 'Folds', 0, 3, 1],
    ['bodyTone', 'Body tone', 0.6, 1, 0.01],
    ['foldTone', 'Fold tone', 0.4, 1, 0.01],
    ['shadeTone', 'Side shade tone', 0.3, 1, 0.01],
    ['outlineW', 'Outline width', 0, 0.08, 0.005],
    ['outlineTone', 'Outline / eye tone', 0, 0.6, 0.01],
  ]],
  ['Outline ghost', [
    ['lineW', 'Line width', 0.005, 0.08, 0.005],
    ['lineTone', 'Line tone', 0.3, 1, 0.01],
  ]],
];

const cards = [];
const holder = document.getElementById('cards');
EXPRESSIONS.forEach((ex, i) => {
  const card = document.createElement('div');
  card.className = 'card';
  const canvas = document.createElement('canvas');
  const label = document.createElement('div');
  label.className = 'label';
  label.innerHTML = `<b>${ex.name}</b><small>${ex.note}</small>`;
  card.append(canvas, label);
  card.addEventListener('click', () => openFocus(i));
  holder.append(card);
  cards.push({ ex, canvas, visible: true });
});

const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    const c = cards.find((k) => k.canvas === en.target);
    if (c) c.visible = en.isIntersecting;
  }
});
cards.forEach((c) => io.observe(c.canvas));

function fit(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return dpr;
}

function poseAt(ex, time) {
  const p = neutralPose();
  ex.pose(((time % ex.period) + ex.period) % ex.period, p);
  return p;
}

const LABEL_FONT = '600 11px -apple-system, system-ui, sans-serif';

// Lays out the ghosts of one expression on a canvas: side by side, or stacked when the canvas is tall.
function render(canvas, ex, time, labels, padTop = 0, padBottom = 0) {
  const dpr = fit(canvas);
  const ctx = canvas.getContext('2d');
  const W = canvas.width / dpr;
  const fullH = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, fullH);
  ctx.translate(0, padTop);
  const H = fullH - padTop - padBottom;
  const styles = set.style === 'both' ? ['solid', 'outline'] : [set.style];
  const stack = styles.length > 1 && H > W * 1.15;
  const n = styles.length;
  const cw = stack ? W : W / n;
  const ch = stack ? H / n : H;
  const unit = Math.min(ch / 2.3, cw / 1.9);
  const pose = poseAt(ex, time);
  styles.forEach((st, i) => {
    const cx = stack ? W / 2 : cw * (i + 0.5);
    const cy = stack ? ch * (i + 0.53) : ch * 0.53;
    drawGhost(ctx, cx, cy, unit, pose, st, set, time);
    if (labels && n > 1) {
      ctx.fillStyle = '#555';
      ctx.font = LABEL_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(st, (stack ? 0 : cw * i) + 10, (stack ? ch * i : 0) + 8);
    }
  });
}

// Full-screen view of one expression.
const focus = document.getElementById('focus');
const focusCanvas = document.getElementById('focusCanvas');
const focusBar = focus.querySelector('.bar');
let focusIndex = -1;
function openFocus(i) {
  focusIndex = (i + EXPRESSIONS.length) % EXPRESSIONS.length;
  const ex = EXPRESSIONS[focusIndex];
  document.getElementById('focusName').textContent = ex.name;
  document.getElementById('focusNote').textContent = ex.note;
  focus.hidden = false;
}
document.getElementById('prev').onclick = () => openFocus(focusIndex - 1);
document.getElementById('next').onclick = () => openFocus(focusIndex + 1);
document.getElementById('close').onclick = () => { focus.hidden = true; focusIndex = -1; };

// Settings menu.
const menu = document.getElementById('menu');
let fpsOut = null;
function buildMenu() {
  menu.innerHTML = '';
  const top = document.createElement('div');
  top.className = 'top';
  top.innerHTML = '<b>Settings</b>';
  const close = document.createElement('button');
  close.textContent = '✕';
  close.onclick = () => { menu.hidden = true; };
  top.append(close);
  menu.append(top);

  const h = document.createElement('h2');
  h.textContent = 'Show';
  menu.append(h);
  const seg = document.createElement('div');
  seg.className = 'seg';
  for (const [v, t] of [['both', 'Both'], ['solid', 'Solid'], ['outline', 'Outline']]) {
    const b = document.createElement('button');
    b.textContent = t;
    b.className = set.style === v ? 'on' : '';
    b.onclick = () => { set.style = v; save(); buildMenu(); };
    seg.append(b);
  }
  menu.append(seg);
  const mseg = document.createElement('div');
  mseg.className = 'seg';
  for (const [v, t] of [[false, 'No mouths'], [true, 'Small mouths']]) {
    const b = document.createElement('button');
    b.textContent = t;
    b.className = set.mouths === v ? 'on' : '';
    b.onclick = () => { set.mouths = v; save(); buildMenu(); };
    mseg.append(b);
  }
  menu.append(mseg);

  for (const [group, items] of SLIDERS) {
    const g = document.createElement('h2');
    g.textContent = group;
    menu.append(g);
    for (const [key, name, min, max, step] of items) {
      const label = document.createElement('label');
      const span = document.createElement('span');
      span.textContent = name;
      const out = document.createElement('output');
      const input = document.createElement('input');
      Object.assign(input, { type: 'range', min, max, step, value: set[key] });
      const show = () => { out.textContent = (+set[key]).toFixed(step < 0.01 ? 3 : step < 1 ? 2 : 0); };
      input.oninput = () => { set[key] = parseFloat(input.value); show(); save(); };
      show();
      label.append(span, out, input);
      menu.append(label);
    }
  }
  const foot = document.createElement('div');
  foot.className = 'foot';
  fpsOut = document.createElement('span');
  const reset = document.createElement('button');
  reset.textContent = 'Reset all';
  reset.onclick = () => { Object.assign(set, DEFAULTS, VIEW); save(); buildMenu(); };
  foot.append(fpsOut, reset);
  menu.append(foot);
}
document.getElementById('gear').onclick = () => { buildMenu(); menu.hidden = !menu.hidden; };
const pauseBtn = document.getElementById('pause');
pauseBtn.onclick = () => { paused = !paused; pauseBtn.textContent = paused ? '▶' : '❚❚'; };

// One loop draws every visible canvas. It counts frames per second for the menu.
let last = performance.now();
let frames = 0;
let fpsTime = last;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && frozen === null) animTime += dt * set.speed;
  if (focusIndex >= 0) {
    render(focusCanvas, EXPRESSIONS[focusIndex], animTime, true, 56, focusBar.offsetHeight + 4);
  } else {
    for (const c of cards) if (c.visible) render(c.canvas, c.ex, animTime, true);
  }
  frames++;
  if (now - fpsTime > 1000) {
    if (fpsOut) fpsOut.textContent = `${Math.round(frames * 1000 / (now - fpsTime))} frames per second`;
    frames = 0;
    fpsTime = now;
  }
  requestAnimationFrame(tick);
}

if (query.has('bench')) {
  const n = 60;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) for (const c of cards) render(c.canvas, c.ex, i * 0.05, true);
  const ms = (performance.now() - t0) / n;
  document.body.dataset.bench = `${ms.toFixed(2)} ms to draw all ${cards.length} cards`;
}
if (query.has('focus')) openFocus(Math.max(0, EXPRESSIONS.findIndex((e) => e.id === query.get('focus'))));
if (query.has('menu')) { buildMenu(); menu.hidden = false; }
status.textContent = '';
requestAnimationFrame(tick);
