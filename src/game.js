/* The game: a board seen from above, the 2D ghost of src/ghost.js, the rules of src/world.js.
   Taps (feedback as in Flat Lab's game.js: a ring at once, red + a low two-note sound + a head shake when it cannot):
     - a floor tile: the ghost glides there along the shortest unlit path;
     - a box: the ghost goes next to it and possesses it (a box a beam hits cannot be possessed);
     - inside a box: a tile in the box's row or column = where the BOX goes (a square marks it); the box itself = leave:
       rings show where the ghost can step out, tap one. A box move refused because the push-out would land the ghost in
       the light is acted out instead (2026-11-22, no text in the game): the box goes in, the light bends, the ghost pops
       out into it, trembles on a red-glowing tile, dives back in, and the box returns.
   Undo takes back one tap (a whole walk, a possession, a box slide); restart starts the level again.
   Screens (2026-11-22): a start screen (the ghost, Play, Levels), the level select (a room of numbered floor tiles per chapter;
   levels open in order, the next two after the furthest solved one always open), and play (back to the levels, a "Solved"
   card). No text explains the rules: each piece's first levels and the animations teach them. Settings (Sound, Levels in order / all open, Reset progress, the build number) are a sheet opened by a gear on the start screen, the level select and in a level; leaving the page during a level pauses it (a card with the sleepy ghost, Resume and Levels; Resume brings back the sound, as in Gloam).
   For the tools: ?manual (no animation loop; __game.advance(s) runs the game), ?level=<id> (straight to that level),
   window.__game. */
import { createWorld, DIRS } from './world.js';
import { LEVELS, CHAPTERS, chapterOf } from '../levels/index.js';
import { DEFAULTS, neutralPose, drawGhost } from './ghost.js';
import { EXPRESSIONS } from './expressions.js';
import { createAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
$('status').textContent = 'Starting the game…';

const query = new URLSearchParams(location.search);
const MANUAL = query.has('manual');
/* the board's tones (2026-11-26: lighter than the first ones, which crushed to black on the phone's OLED at low
   brightness, so a hole in the floor looked like a tile) */
const BOARD = { slab: '#18181b', floor: '#26262b', ice: '#30353e', box: ['#4a4a51', '#38383e'], boxLocked: ['#3a3a40', '#2c2c31'] };
const audio = createAudio();
const EXPR = Object.fromEntries(EXPRESSIONS.map((e) => [e.id, e]));
const SET = { ...DEFAULTS };
try { Object.assign(SET, JSON.parse(localStorage.getItem('ghost.sheet.v1') || '{}')); } catch (e) { /* defaults */ }
/* no white glow under the ghost in the game: a dark shadow on the floor instead (drawGhostShadow) */
SET.glow = 0;
/* The game's ghost (2026-11-27, the user's pick after the looks A-E; was the flat white "raised piece"): a round ghost
   made of light, from a reference he chose (round, nub arms, a wavy hem, no feet; drawn our own way). The body is
   luminous all the way down: white at the head, shading to a pale cool blue-white at the edges (lit from inside, no
   grey; a see-through body showed the dark floor as a grey band); only the hem's tips fade, like mist; the face is drawn
   after the tint, so it is never tinted; a thin white rim and a tight cool glow keep the outline crisp on a dim screen.
   Shape 'blob', the arms and the parts 'body' / 'face' / 'rim' are in src/ghost.js. */
const GHOST = { ...SET, shape: 'blob', width: 1.08, height: 1.32, hemWaves: 3, hemAmp: 0.05, bodyTone: 1, folds: 0,
  outlineW: 0, eyeTone: 0.1, eyeY: -0.02, eyeGap: 0.26, eyeSize: 1.2, eyeTall: 1.35, mouths: true };
const GBODY = { ...GHOST, part: 'body', noShade: true };
const GFACE = { ...GHOST, part: 'face' };
const GRIM = { ...GHOST, part: 'rim', rimW: 0.022, rimTone: 1 };
const HALO = '190, 220, 255';
let bodyCanvas = null;
let rimCanvas = null;
function drawGameGhost(c, x, y, unit, pose, time) {
  const sc = c.getTransform().a || 1;
  const box = 3.2 * unit;
  const px = Math.ceil(box * sc);
  if (!bodyCanvas) bodyCanvas = document.createElement('canvas');
  if (!rimCanvas) rimCanvas = document.createElement('canvas');
  for (const cv of [bodyCanvas, rimCanvas]) if (cv.width !== px) { cv.width = px; cv.height = px; }
  const ox = box / 2;
  const oy = box * 0.55;
  const u = unit * GHOST.size;
  const fy = -SET.floatH * pose.float * Math.sin(time * Math.PI * 2 * SET.floatSpeed);
  const bx = ox + pose.x * u;
  const by = oy + (pose.y + fy) * u;
  const o = bodyCanvas.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, px, px);
  o.setTransform(sc, 0, 0, sc, 0, 0);
  drawGhost(o, ox, oy, unit, pose, 'solid', GBODY, time);
  /* the inner light: white around the head, cool at the edges */
  o.globalCompositeOperation = 'source-atop';
  const lg = o.createRadialGradient(bx, by - 0.22 * u, 0.05 * u, bx, by - 0.1 * u, 0.85 * u);
  lg.addColorStop(0, 'rgb(255, 255, 255)');
  lg.addColorStop(0.55, 'rgb(246, 249, 255)');
  lg.addColorStop(1, 'rgb(196, 214, 238)');
  o.fillStyle = lg;
  o.fillRect(0, 0, box, box);
  /* the hem's tips fade like mist over a short span */
  o.globalCompositeOperation = 'destination-in';
  const mg = o.createLinearGradient(0, by + 0.5 * u, 0, by + 0.7 * u);
  mg.addColorStop(0, 'rgba(0, 0, 0, 1)');
  mg.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  o.fillStyle = mg;
  o.fillRect(0, 0, box, box);
  o.globalCompositeOperation = 'source-over';
  drawGhost(o, ox, oy, unit, pose, 'solid', GFACE, time);
  const r = rimCanvas.getContext('2d');
  r.setTransform(1, 0, 0, 1, 0, 0);
  r.clearRect(0, 0, px, px);
  r.setTransform(sc, 0, 0, sc, 0, 0);
  drawGhost(r, ox, oy, unit, pose, 'solid', GRIM, time);
  c.save();
  c.shadowColor = `rgba(${HALO}, ${0.45 * pose.alpha})`;
  c.shadowBlur = unit * 0.12 * sc;
  c.drawImage(bodyCanvas, x - ox, y - oy, box, box);
  c.shadowBlur = unit * 0.05 * sc;
  c.shadowColor = `rgba(${HALO}, ${0.5 * pose.alpha})`;
  c.globalAlpha *= 0.85;
  c.drawImage(rimCanvas, x - ox, y - oy, box, box);
  c.restore();
}
/* the ghost's shadow on the floor, where the ghost is (it glides with it), smaller and fainter as the ghost bobs up */
function drawGhostShadow(c, x, floorY, unit, pose, time) {
  const bob = Math.sin(time * Math.PI * 2 * SET.floatSpeed) * pose.float;
  const lift = Math.max(0, -pose.y) * 2;
  const k = Math.max(0, 1 - 0.18 * bob - lift) * pose.alpha * (pose.shadow ?? 1);
  if (k <= 0.01) return;
  c.save();
  c.translate(x + pose.x * unit, floorY);
  c.scale(unit * 0.6 * (0.8 + 0.2 * k), unit * 0.17 * (0.8 + 0.2 * k));
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0, 0, 0, ${0.85 * k})`);
  g.addColorStop(0.5, `rgba(0, 0, 0, ${0.5 * k})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/* the build number, shown small in Settings: raise it by one in every commit that changes what the phone loads */
const BUILD = 31;

const STEP_S = 0.16;
const BOX_S = 0.17;
const POSSESS_S = 0.42;
const LEAVE_S = 0.38;
const EJECT_S = 0.95;
const BUMP_S = 1.6;
/* a refused move, as fractions of BUMP_S: the box is in at IN, the ghost out at OUT, it dives back at BACK, is in at HOME */
const BUMP = { in: 0.13, out: 0.28, back: 0.7, home: 0.82 };
const BEAM = '255, 214, 150';
const MARK = '233, 228, 216';
const RED = '196, 87, 79';
const KEY = 'ghost.game.v1';

/* ---------- state ---------- */
let levelIndex = 0;
let world = null;
let S = null;
let history = [];
let moveCount = 0;
let queue = [];
let cur = null;
let clock = 0;
let won = false;
let leaving = false;
let marker = null;
let reaction = null;
let lastDir = [0, 1];
let idleSince = 0;
let screen = 'play';
let levelT0 = -10;
const progress = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })();
const saveProgress = () => { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* ignore */ } };

function loadLevel(i) {
  levelIndex = (i + LEVELS.length) % LEVELS.length;
  const lv = LEVELS[levelIndex];
  world = createWorld(lv);
  findPillars();
  S = world.start();
  history = [];
  moveCount = 0;
  queue = [];
  cur = null;
  won = false;
  leaving = false;
  marker = null;
  possessFade = new Map();
  ghostAt = [-9, -9];
  flows = new Map();
  reaction = null;
  idleSince = clock;
  levelT0 = clock;
  const ch = chapterOf(levelIndex);
  $('levelName').textContent = lv.name;
  $('levelNum').textContent = `${ch.name} · ${levelIndex - LEVELS.findIndex((l) => l.id === ch.from) + 1}`;
  $('win').hidden = true;
  progress.level = lv.id;
  saveProgress();
  layout();
}

/* ---------- actions: each one animates from `before` to `after` ---------- */
const busy = () => !!cur || queue.length > 0;
function enqueue(before, m) {
  const after = world.apply(before, m);
  const eject = world.pushedOut(before, after, m);
  /* a box move may slide several tiles on ice: it takes BOX_S per tile */
  let tiles = 1;
  if (m.type === 'move') {
    const b0 = before.boxes.find((q) => q.id === m.box);
    const b1 = after.boxes.find((q) => q.id === m.box);
    tiles = Math.max(1, Math.abs(b1.x - b0.x) + Math.abs(b1.y - b0.y));
  }
  const dur = m.type === 'step' ? STEP_S : m.type === 'possess' ? POSSESS_S : m.type === 'leave' ? LEAVE_S : eject ? EJECT_S + BOX_S * (tiles - 1) : BOX_S * tiles;
  queue.push({ m, before, after, eject, dur, t: 0 });
  return after;
}
/* a new tap while moving: finish the step in progress, drop the rest */
function settle() {
  if (cur) { S = cur.after; cur = null; }
  queue = [];
}
function commit(moves) {
  history.push(S);
  moveCount++;
  let st = S;
  for (const m of moves) st = enqueue(st, m);
  S = st;
}

/* ---------- taps ---------- */
function showMarker(kind, x, y, ok) { marker = { kind, x, y, ok, t0: clock }; }
function deny(x, y, kind = 'ring') {
  showMarker(kind, x, y, false);
  audio.deny();
  if (!busy()) reaction = { id: 'no', t0: clock, offset: 0.25, dur: 1.9 };
}
const dirTo = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];

function tapTile(x, y) {
  audio.start();
  if (won) return;
  if (busy()) settle();
  const bm = world.beams(S);
  const box = world.boxAt(S, x, y);
  if (S.inside != null) {
    const me = S.boxes.find((b) => b.id === S.inside);
    if (x === me.x && y === me.y) {
      leaving = !leaving;
      if (leaving && !leaveTiles().length) { leaving = false; deny(x, y, 'square'); }
      return;
    }
    if (leaving) {
      const m = world.moves(S).find((q) => q.type === 'leave' && q.to[0] === x && q.to[1] === y);
      leaving = false;
      if (m) { showMarker('ring', x, y, true); commit([m]); } else deny(x, y);
      return;
    }
    if (x === me.x || y === me.y) {
      const r = world.boxTry(S, x, y, true);
      if (r) {
        showMarker('square', x, y, !r.refused);
        if (r.list.length) commit(r.list);
        if (r.refused) queue.push({ m: { type: 'bump', d: r.refused.d, box: r.refused.box }, before: S, after: S, hyp: world.apply(S, r.refused), dur: BUMP_S, t: 0 });
        return;
      }
      deny(x, y, 'square');
      return;
    }
    deny(x, y, 'square');
    return;
  }
  if (box) {
    if (bm.hit.has(box.id)) { deny(x, y, 'square'); return; }
    let best = null;
    for (const d of DIRS) {
      const sx = box.x - d[0];
      const sy = box.y - d[1];
      const p = sx === S.ghost[0] && sy === S.ghost[1] ? [] : world.path(S, [sx, sy]);
      if (p && (!best || p.length < best.p.length)) best = { p, d };
    }
    if (!best) { deny(x, y, 'square'); return; }
    showMarker('square', x, y, true);
    commit([...best.p, { type: 'possess', d: best.d, to: [box.x, box.y], box: box.id }]);
    return;
  }
  if (x === S.ghost[0] && y === S.ghost[1]) return;
  const p = world.path(S, [x, y]);
  if (p && p.length) { showMarker('ring', x, y, true); commit(p); } else deny(x, y);
}
function leaveTiles() { return S.inside == null ? [] : world.moves(S).filter((m) => m.type === 'leave').map((m) => m.to); }

function undo() {
  audio.start();
  if (!history.length) return;
  queue = [];
  cur = null;
  S = history.pop();
  moveCount = Math.max(0, moveCount - 1);
  won = false;
  leaving = false;
  $('win').hidden = true;
  reaction = null;
}
function restart() { audio.start(); loadLevel(levelIndex); }

/* ---------- layout ---------- */
const canvas = $('board');
let ctx = canvas.getContext('2d');
let T = 40;
let OX = 0;
let OY = 0;
let CW = 0;
let CH = 0;
let DPR = 1;
function layout() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  CW = canvas.clientWidth;
  CH = canvas.clientHeight;
  canvas.width = Math.round(CW * DPR);
  canvas.height = Math.round(CH * DPR);
  if (!world) return;
  fitTo(CW, CH, 76, 132, 16);
}
/* place the board in a w x h area, leaving `top`, `bottom` and `side` free: sets T, OX, OY */
function fitTo(CW, CH, top, bottom, side) {
  /* the outer walls are not drawn, so it fits the floor (and the emitters' housings, which reach 0.35 of a tile out of it) */
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const t = world.tile(x, y);
    if (t !== 'floor' && t !== 'exit' && t !== 'gate' && t !== 'door') continue;
    x0 = Math.min(x0, x - 0.35); y0 = Math.min(y0, y - 0.35); x1 = Math.max(x1, x + 1.35); y1 = Math.max(y1, y + 1.35);
  }
  T = Math.min((CW - 2 * side) / (x1 - x0), (CH - top - bottom) / (y1 - y0), 110);
  T = Math.floor(T);
  OX = Math.round((CW - T * (x1 - x0)) / 2 - x0 * T);
  OY = Math.round(top + (CH - top - bottom - T * (y1 - y0)) / 2 - y0 * T);
}
window.addEventListener('resize', layout);
const cx = (x) => OX + (x + 0.5) * T;
const cy = (y) => OY + (y + 0.5) * T;

/* ---------- drawing ---------- */
const ease = (k) => k * k * (3 - 2 * k);
const clamp01 = (k) => Math.max(0, Math.min(1, k));
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* The look (2026-11-21): the room is its floor, a grid of rounded tiles on a slab; the outer walls are not drawn; boxes
   have a top face and a front edge; the light washes the tiles it crosses and splashes where it stops. (A 'classic' look
   with flat grey walls was dropped on 2026-11-22, the user's choice.) */

/* walls that touch nothing outside the room (a pillar in the middle) are drawn as holes in the floor; the others are
   the room's edge and are not drawn in the new look */
let pillars = new Set();
function findPillars() {
  const outside = new Set();
  const todo = [];
  const solid = (x, y) => { const t = world.tile(x, y); return t !== 'floor' && t !== 'exit' && t !== 'gate' && t !== 'door'; };
  for (let x = -1; x <= world.W; x++) for (const y of [-1, world.H]) todo.push([x, y]);
  for (let y = 0; y < world.H; y++) for (const x of [-1, world.W]) todo.push([x, y]);
  while (todo.length) {
    const [x, y] = todo.pop();
    const k = `${x},${y}`;
    if (outside.has(k)) continue;
    outside.add(k);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < -1 || ny < -1 || nx > world.W || ny > world.H) continue;
      if (nx >= 0 && ny >= 0 && nx < world.W && ny < world.H && !solid(nx, ny)) continue;
      todo.push([nx, ny]);
    }
  }
  pillars = new Set();
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) if (solid(x, y) && !outside.has(`${x},${y}`)) pillars.add(`${x},${y}`);
}

/* a gate: bars across the tile, bright when closed, faint when open; a sensor: a lens on the wall's face toward the room,
   dark until a beam reaches it */
function drawGate(x, y, powered) {
  const X = cx(x);
  const Y = cy(y);
  const vertical = passageAcross(x, y);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, T * 0.055);
  ctx.strokeStyle = powered ? 'rgba(232, 232, 234, 0.14)' : 'rgba(232, 232, 234, 0.8)';
  for (const k of [-0.22, 0, 0.22]) {
    ctx.beginPath();
    if (vertical) { ctx.moveTo(X + k * T, Y - T * 0.3); ctx.lineTo(X + k * T, Y + T * 0.3); }
    else { ctx.moveTo(X - T * 0.3, Y + k * T); ctx.lineTo(X + T * 0.3, Y + k * T); }
    ctx.stroke();
  }
}
function drawSensor(x, y, on) {
  let d = [0, 1];
  for (const q of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = world.tile(x + q[0], y + q[1]); if (t === 'floor' || t === 'gate' || t === 'exit') d = q; }
  const X = cx(x) + d[0] * T * 0.38;
  const Y = cy(y) + d[1] * T * 0.38;
  ctx.fillStyle = '#1c1c20';
  const w = d[0] ? T * 0.26 : T * 0.5;
  const h = d[0] ? T * 0.5 : T * 0.26;
  roundRect(cx(x) + d[0] * T * 0.36 - w / 2, cy(y) + d[1] * T * 0.36 - h / 2, w, h, T * 0.1);
  ctx.fill();
  if (on) {
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, T * 0.4);
    g.addColorStop(0, `rgba(${BEAM}, 0.7)`);
    g.addColorStop(1, `rgba(${BEAM}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(X - T * 0.4, Y - T * 0.4, T * 0.8, T * 0.8);
  }
  ctx.fillStyle = on ? 'rgb(255, 240, 215)' : '#000';
  ctx.strokeStyle = on ? 'rgb(255, 240, 215)' : 'rgba(232, 232, 234, 0.7)';
  ctx.lineWidth = Math.max(1.5, T * 0.04);
  ctx.beginPath();
  ctx.arc(X, Y, T * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
/* a veil: a soft white line on the edge between two tiles, waving gently like the ghost's hem (the ghost floats through
   it; boxes cannot cross it) */
/* a veil: a straight line on the tile edge, a cool blue-white (never the beams' warm colour: light stops the ghost, a veil
   lets it through), glowing with a slow breath (2026-11-27, the user's pick over dashes and dots; it was a wavy line) */
const VEIL = '190, 220, 255';
function drawVeils() {
  for (const [x, y, side] of world.veils) {
    const ax = side === 'R' ? x + 1 : x + 0.14;
    const ay = side === 'R' ? y + 0.14 : y + 1;
    const bx = side === 'R' ? x + 1 : x + 0.86;
    const by = side === 'R' ? y + 0.86 : y + 1;
    /* one breath every 2.8 s, the same for all veils so a row of them breathes as one */
    const breathe = 0.5 + 0.5 * Math.sin(clock * (2 * Math.PI / 2.8));
    ctx.lineCap = 'round';
    for (const [lw, al] of [[0.22 + 0.14 * breathe, 0.05 + 0.1 * breathe], [0.13, 0.18 + 0.17 * breathe], [0.055, 0.75 + 0.25 * breathe]]) {
      ctx.strokeStyle = `rgba(${VEIL}, ${al})`;
      ctx.lineWidth = T * lw;
      ctx.beginPath();
      ctx.moveTo(OX + ax * T, OY + ay * T);
      ctx.lineTo(OX + bx * T, OY + by * T);
      ctx.stroke();
    }
  }
}

/* a plate: a thin square that peeks out around a box standing on it, glowing while pressed; a door: a light grey bar across
   the passage while closed (it stops light; not a square, so it is never taken for a box), two short stubs while open */
function drawPlate(x, y, pressed) {
  const s = T * 0.9;
  ctx.lineWidth = Math.max(1.5, T * 0.035);
  ctx.strokeStyle = pressed ? 'rgba(255, 255, 255, 0.95)' : 'rgba(232, 232, 234, 0.45)';
  roundRect(cx(x) - s / 2, cy(y) - s / 2, s, s, s * 0.2);
  /* dashed: a marked spot where a box goes, never taken for a box */
  ctx.setLineDash(pressed ? [] : [s * 0.1, s * 0.08]);
  ctx.stroke();
  ctx.setLineDash([]);
  if (pressed) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = T * 0.12;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(232, 232, 234, 0.4)';
    ctx.beginPath();
    ctx.arc(cx(x), cy(y), T * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}
/* does the passage through tile (x, y) run left-right? (the way to an exit beside it decides; otherwise open tiles on both
   sides) */
function passageAcross(x, y) {
  const t = (dx, dy) => world.tile(x + dx, y + dy);
  if (t(-1, 0) === 'exit' || t(1, 0) === 'exit') return true;
  if (t(0, -1) === 'exit' || t(0, 1) === 'exit') return false;
  const op = (v) => v === 'floor' || v === 'gate' || v === 'door';
  const lr = op(t(-1, 0)) && op(t(1, 0));
  const ud = op(t(0, -1)) && op(t(0, 1));
  return lr && !ud ? true : ud && !lr ? false : op(t(-1, 0)) || op(t(1, 0));
}
function drawDoor(x, y, openNow) {
  const X = cx(x);
  const Y = cy(y);
  /* the bar stands across the way it guards: upright when the passage runs left-right (an exit beside it, or open tiles
     on both sides and not above and below) */
  const upright = passageAcross(x, y);
  const len = T * 0.9;
  const th = T * 0.22;
  ctx.fillStyle = openNow ? 'rgba(199, 199, 204, 0.3)' : '#c7c7cc';
  if (!openNow) {
    if (upright) roundRect(X - th / 2, Y - len / 2, th, len, th / 2);
    else roundRect(X - len / 2, Y - th / 2, len, th, th / 2);
    ctx.fill();
  } else {
    const st = T * 0.12;
    if (upright) { roundRect(X - th / 2, Y - len / 2, th, st, st / 2); ctx.fill(); roundRect(X - th / 2, Y + len / 2 - st, th, st, st / 2); ctx.fill(); }
    else { roundRect(X - len / 2, Y - th / 2, st, th, st / 2); ctx.fill(); roundRect(X + len / 2 - st, Y - th / 2, st, th, st / 2); ctx.fill(); }
  }
}
function drawGatesSensors(bm, st) {
  for (const [x, y] of world.plates) drawPlate(x, y, !!(st && world.boxAt(st, x, y)));
  for (const [x, y] of world.doors) drawDoor(x, y, bm.doorsOpen);
  for (const [x, y] of world.gates) drawGate(x, y, bm.powered);
  for (const [x, y] of world.sensors) drawSensor(x, y, bm.sensorsLit.has(world.id(x, y)));
}

/* how far tile (x, y) has appeared since the level started (a wave from the top left, under half a second) */
function appear(x, y) { return clamp01((clock - levelT0 - (x + y) * 0.03) / 0.25); }

function drawTiles(lit) {
  const open = (x, y) => { const t = world.tile(x, y); return t === 'floor' || t === 'exit' || t === 'gate' || t === 'door'; };
  const pad = T * 0.07;
  ctx.globalAlpha = appear(0, 0);
  ctx.fillStyle = BOARD.slab;
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    if (!open(x, y)) continue;
    roundRect(OX + x * T - pad, OY + y * T - pad, T + 2 * pad, T + 2 * pad, T * 0.24);
    ctx.fill();
  }
  const ins = T * 0.06;
  for (let y = 0; y < world.H; y++) for (let x = 0; x < world.W; x++) {
    const X = OX + x * T;
    const Y = OY + y * T;
    if (open(x, y)) {
      const ap = appear(x, y);
      const sh = (T - 2 * ins) * 0.08 * (1 - ap);
      ctx.globalAlpha = ap;
      ctx.fillStyle = BOARD.floor;
      roundRect(X + ins + sh, Y + ins + sh, T - 2 * ins - 2 * sh, T - 2 * ins - 2 * sh, T * 0.17);
      ctx.fill();
      if (world.onIce(x, y)) drawIce(X + ins + sh, Y + ins + sh, T - 2 * ins - 2 * sh);
      if (lit.has(world.id(x, y))) {
        ctx.fillStyle = `rgba(${BEAM}, 0.08)`;
        roundRect(X + ins + sh, Y + ins + sh, T - 2 * ins - 2 * sh, T - 2 * ins - 2 * sh, T * 0.17);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (pillars.has(`${x},${y}`)) {
      /* a wall inside the room is a hole in the floor, like the outer walls: only boxes are raised */
      ctx.fillStyle = '#000';
      roundRect(X + ins, Y + ins, T - 2 * ins, T - 2 * ins, T * 0.17);
      ctx.fill();
    }
  }
  const [ex, ey] = world.exit;
  const X = cx(ex);
  const Y = cy(ey);
  const breathe = 0.5 + 0.5 * Math.sin(clock * 1.8);
  const g = ctx.createRadialGradient(X, Y, 0, X, Y, T * 0.75);
  g.addColorStop(0, `rgba(255, 255, 255, ${0.16 + 0.06 * breathe})`);
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(X - T, Y - T, 2 * T, 2 * T);
  /* the exit's ring fades out as the ghost reaches it (build 22, the user: it showed under the ghost on a win); not in the
     ghostAt starts off the board, so the ring shows until the ghost is drawn) */
  const near = clamp01((Math.hypot(ghostAt[0] - ex, ghostAt[1] - ey) - 0.25) / 0.5);
  if (near > 0) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.75 + 0.2 * breathe) * near})`;
    ctx.lineWidth = Math.max(1.5, T * 0.05);
    ctx.beginPath();
    ctx.arc(X, Y, T * (0.25 + 0.015 * breathe), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const e of world.emitters) {
    const hx = cx(e.x) + e.d[0] * T * 0.36;
    const hy = cy(e.y) + e.d[1] * T * 0.36;
    const w = e.d[0] ? T * 0.26 : T * 0.5;
    const h = e.d[0] ? T * 0.5 : T * 0.26;
    ctx.fillStyle = '#1c1c20';
    roundRect(hx - w / 2, hy - h / 2, w, h, T * 0.1);
    ctx.fill();
    const lx = cx(e.x) + e.d[0] * T * 0.47;
    const ly = cy(e.y) + e.d[1] * T * 0.47;
    const lw = e.d[0] ? T * 0.07 : T * 0.3;
    const lh = e.d[0] ? T * 0.3 : T * 0.07;
    ctx.fillStyle = 'rgb(255, 240, 215)';
    roundRect(lx - lw / 2, ly - lh / 2, lw, lh, Math.min(lw, lh) / 2);
    ctx.fill();
  }
}

/* ice: a lighter, cooler tile with two diagonal glints (boxes slide on it; the ghost floats over it) */
function drawIce(X, Y, s) {
  ctx.fillStyle = BOARD.ice;
  roundRect(X, Y, s, s, s * 0.18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(235, 242, 255, 0.16)';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(X + s * 0.25, Y + s * 0.55); ctx.lineTo(X + s * 0.55, Y + s * 0.25);
  ctx.moveTo(X + s * 0.45, Y + s * 0.75); ctx.lineTo(X + s * 0.75, Y + s * 0.45);
  ctx.stroke();
}

const px = ([x, y]) => [OX + x * T, OY + y * T];
function drawBeams(segs) {
  const layers = [[0.7, BEAM, 0.045], [0.26, BEAM, 0.16], [0.1, BEAM, 0.5], [0.04, '255, 246, 230', 1]];
  segs.forEach((s, i) => {
    const pts = s.points.map(px);
    const f = 0.93 + 0.07 * Math.sin(clock * 19 + i * 1.7);
    for (const [w, col, a] of layers) {
      ctx.strokeStyle = `rgba(${col}, ${a * f})`;
      ctx.lineWidth = T * w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    if (s.end === 'box' || s.end === 'wall') {
      const [x, y] = pts[pts.length - 1];
      const g = ctx.createRadialGradient(x, y, 0, x, y, T * 0.32);
      g.addColorStop(0, `rgba(${BEAM}, ${0.45 * f})`);
      g.addColorStop(1, `rgba(${BEAM}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - T * 0.32, y - T * 0.32, T * 0.64, T * 0.64);
    }
  });
}

/* the ghost's eyes on a box it possesses, the same on a mirror box (2026-11-27: the mirror's line steps aside instead) */
function drawEyes(s, opts) {
  if (!(opts.eyes > 0)) return;
  ctx.globalAlpha = opts.eyes;
  ctx.fillStyle = '#f2f2f2';
  const h = Math.max(s * 0.11 * (opts.open ?? 1), s * 0.015);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 0.15 + opts.lx * s * 0.08, -s * 0.02 + opts.ly * s * 0.06, s * 0.065, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* a mirror box (2026-11-27, the user's design: the eyes were squeezed into a corner beside the old diagonal): a steel-blue
   frame instead of the white one; empty, a bright line along the mirror's diagonal; possessed, the line fades out in 0.05 s
   and two bright corners at its ends show the direction instead (its eyes take the middle); back in 0.2 s when it leaves */
const STEEL = ['200, 218, 238', '112, 138, 170'];
/* empty: the line across ('/' from lower left to upper right); possessed: instead of it, the two corners at its ends; an
   empty tumbling mirror also shows a dot in each of the other two corners (where it flips to). line = how much of the line shows.
   flip 0..1 while a tumbling mirror moves (dir 1 = clockwise, when it moves right or down; -1 the other way): the line turns
   a quarter; each corner slides along the frame to the next corner, its length kept, fast at first and settling
   (2026-11-27, the user: turning the corners looked bad; build 14: no stretching, no slow start) */
function mirrorCorners(kind, s, r, hit, tumble, flip, inside, line, dir = 1, lineKind = kind) {
  const h = s / 2;
  const leg = s * 0.3;
  const arc = Math.PI * r / 2;
  const edge = 2 * h - 2 * r;
  const Q = arc + edge;
  const P = 4 * Q;
  /* a point on the frame at length u, clockwise from the middle of the upper left corner's arc */
  const at = (u) => {
    u = ((u % P) + P) % P;
    const side = Math.floor(u / Q);
    let v = u - side * Q;
    /* each quarter: the second half of a corner's arc, the straight edge, the first half of the next corner's arc */
    const centres = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const a0 = [Math.PI * 1.25, Math.PI * 1.75, Math.PI * 0.25, Math.PI * 0.75];
    const [cx1, cy1] = centres[side];
    const [cx2, cy2] = centres[(side + 1) % 4];
    if (v < arc / 2) {
      const ang = a0[side] + (v / r);
      return [cx1 * (h - r) + r * Math.cos(ang), cy1 * (h - r) + r * Math.sin(ang)];
    }
    v -= arc / 2;
    if (v < edge) {
      const ang = a0[side] + Math.PI / 4;
      const x0 = cx1 * (h - r) + r * Math.cos(ang);
      const y0 = cy1 * (h - r) + r * Math.sin(ang);
      const dx = Math.sign(cx2 - cx1);
      const dy = Math.sign(cy2 - cy1);
      return [x0 + dx * v, y0 + dy * v];
    }
    v -= edge;
    const ang = a0[(side + 1) % 4] - Math.PI / 4 + v / r;
    return [cx2 * (h - r) + r * Math.cos(ang), cy2 * (h - r) + r * Math.sin(ang)];
  };
  const span = (u0, u1) => {
    const n = Math.max(6, Math.ceil(Math.abs(u1 - u0) / (s * 0.02)));
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(u0 + (u1 - u0) * i / n);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
  };
  /* the corners as places on the frame: upper left 0, upper right Q, lower right 2Q, lower left 3Q */
  const U = { '-1,-1': 0, '1,-1': Q, '1,1': 2 * Q, '-1,1': 3 * Q };
  const main = kind === '/' ? [[-1, 1], [1, -1]] : [[-1, -1], [1, 1]];
  const other = kind === '/' ? [[-1, -1], [1, 1]] : [[-1, 1], [1, -1]];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (line > 0) {
    /* the line never turns: it shows the mirror's direction after the move (build 15, the user: when the ghost left, the
       line turned into place) */
    const k = h - s * 0.14;
    const lm = lineKind === '/' ? [[-1, 1], [1, -1]] : [[-1, -1], [1, 1]];
    ctx.save();
    if (tumble) {
      /* a tumbling mirror: a dot in each of the other two corners (where it flips to), fading with the line, so nothing
         while the ghost is inside (build 18, the user: bigger dots; a faint second line read as an X) */
      ctx.globalAlpha = line * 0.85;
      ctx.fillStyle = '#eef4fb';
      for (const [sx, sy] of lm) {
        ctx.beginPath();
        ctx.arc(sx * (h - s * 0.18), -sy * (h - s * 0.18), Math.max(2.5, s * 0.075), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = line;
    ctx.strokeStyle = hit ? 'rgb(255, 236, 205)' : '#eef4fb';
    ctx.lineWidth = Math.max(2.5, T * 0.07);
    ctx.beginPath();
    ctx.moveTo(lm[0][0] * k, lm[0][1] * k);
    ctx.lineTo(lm[1][0] * k, lm[1][1] * k);
    ctx.stroke();
    ctx.restore();
  }
  /* the corners only while the line is gone (build 12, the user: on a lit mirror the corners crowded the beam's ends) */
  if (line < 1) {
    const L0 = 2 * (leg - r) + arc;
    const w0 = inside ? Math.max(3, T * 0.08) : Math.max(2.5, T * 0.07);
    /* fast at once, slowing as it settles (build 14, the user: start as soon as the tile is tapped, keep the length) */
    const t = 1 - Math.pow(1 - clamp01(flip), 3);
    ctx.globalAlpha = 1 - line;
    ctx.strokeStyle = hit ? 'rgb(255, 236, 205)' : '#eef4fb';
    ctx.lineWidth = w0;
    for (const [sx, sy] of main) {
      const c = U[`${sx},${sy}`] + dir * Q * t;
      span(c - L0 / 2, c + L0 / 2);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/* tumbling mirrors whose corners are flowing to their new place after a move: id -> { from, to, t0, dir } (reset with the level) */
const FLOW_S = 0.4;
let flows = new Map();

/* the joining line's fade: when each box last changed between empty and possessed (reset with the level) */
let possessFade = new Map();
function mirrorLineShown(id, inside) {
  let e = possessFade.get(id);
  if (!e) { e = { inside, t: -10 }; possessFade.set(id, e); }
  if (e.inside !== inside) { e.inside = inside; e.t = clock; }
  /* out in 0.05 s (the eyes appear at once: both showing together looked wrong, the user), back in 0.2 s when it leaves */
  const k = clamp01((clock - e.t) / (inside ? 0.05 : 0.2));
  return inside ? 1 - k : k;
}

function drawBox(b, X, Y, opts) {
  opts.kind = b.kind;
  const s = T * 0.78 * (opts.scale || 1);
  const dep = T * 0.07;
  const r = s * 0.16;
  ctx.save();
  ctx.translate(X, Y);
  ctx.rotate(opts.rot || 0);
  ctx.fillStyle = '#08080a';
  roundRect(-s / 2, -s / 2 + dep * 0.6, s, s, r);
  ctx.fill();
  /* white outline (steel blue on a mirror box) = the ghost can use this box (bright and thicker while it is inside); a box
     the light hits is locked: no white (a faint steel frame), a darker top, and the face the beam strikes glows */
  const locked = opts.hit && !opts.inside;
  const g = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
  g.addColorStop(0, locked ? BOARD.boxLocked[0] : BOARD.box[0]);
  g.addColorStop(1, locked ? BOARD.boxLocked[1] : BOARD.box[1]);
  ctx.fillStyle = g;
  roundRect(-s / 2, -s / 2 - dep * 0.4, s, s, r);
  ctx.fill();
  const steel = b.kind !== 'box';
  if (steel) {
    /* a metal frame: light at the top left, darker at the bottom right; faint when locked */
    const sg = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    const al = locked ? 0.3 : opts.inside ? 1 : 0.9;
    sg.addColorStop(0, `rgba(${STEEL[0]}, ${al})`);
    sg.addColorStop(1, `rgba(${STEEL[1]}, ${al})`);
    ctx.lineWidth = opts.inside ? Math.max(2, T * 0.045) : Math.max(1.5, T * 0.035);
    ctx.strokeStyle = sg;
    ctx.stroke();
  }
  if (!locked && !steel) {
    ctx.lineWidth = opts.inside ? Math.max(2, T * 0.045) : Math.max(1.5, T * 0.03);
    ctx.strokeStyle = opts.inside ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.6)';
    ctx.stroke();
  } else if (locked) {
    if (!steel) {
      ctx.lineWidth = Math.max(1, T * 0.018);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.stroke();
    }
    for (const [dx, dy] of opts.hitFrom || []) {
      const fx = -dx * s * 0.5;
      const fy = -dy * s * 0.5 - dep * 0.4;
      const gl = ctx.createRadialGradient(fx, fy, 0, fx, fy, s * 0.5);
      gl.addColorStop(0, `rgba(${BEAM}, 0.55)`);
      gl.addColorStop(1, `rgba(${BEAM}, 0)`);
      ctx.save();
      roundRect(-s / 2, -s / 2 - dep * 0.4, s, s, r);
      ctx.clip();
      ctx.fillStyle = gl;
      ctx.fillRect(-s, -s, 2 * s, 2 * s);
      ctx.restore();
      ctx.strokeStyle = `rgba(${BEAM}, 0.95)`;
      ctx.lineWidth = Math.max(2, T * 0.045);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const half = s * 0.32;
      if (dx) { ctx.moveTo(fx, fy - half); ctx.lineTo(fx, fy + half); } else { ctx.moveTo(fx - half, fy); ctx.lineTo(fx + half, fy); }
      ctx.stroke();
    }
  }
  ctx.translate(0, -dep * 0.4);
  if (steel) mirrorCorners(opts.flow ? opts.flow.from : b.kind, s, r, opts.hit, b.tumble, opts.flow ? opts.flow.p : opts.flip || 0, opts.inside, mirrorLineShown(b.id, !!(opts.inside || opts.lineOff)), opts.flow ? opts.flow.dir : opts.flipDir || 1, opts.lineKind || b.kind);
  drawEyes(s, opts);
  ctx.restore();
}

/* where the ghost was drawn last frame, in tiles (the ring fades as it gets there) */
let ghostAt = [-9, -9];
function drawMarker() {
  if (!marker) return;
  const age = clock - marker.t0;
  if (age > 1.2) { marker = null; return; }
  const k = age / 1.2;
  const col = marker.ok ? MARK : RED;
  /* a ring fades out as the ghost reaches it (it showed through the ghost's see-through hem, the user) */
  const near = marker.kind === 'ring' ? clamp01((Math.hypot(ghostAt[0] - marker.x, ghostAt[1] - marker.y) - 0.25) / 0.5) : 1;
  if (near <= 0) return;
  ctx.strokeStyle = `rgba(${col}, ${(1 - k) * 0.9 * near})`;
  ctx.lineWidth = Math.max(1.5, T * 0.045);
  const X = cx(marker.x);
  const Y = cy(marker.y);
  if (marker.kind === 'ring') {
    ctx.beginPath();
    ctx.arc(X, Y, T * (0.18 + 0.16 * ease(Math.min(1, k * 2))), 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const s = T * (0.86 + 0.08 * ease(Math.min(1, k * 2)));
    roundRect(X - s / 2, Y - s / 2, s, s, s * 0.14);
    ctx.stroke();
  }
}

function blinkAt(t) {
  const k = t % 3.7;
  return k < 0.16 ? Math.abs(k - 0.08) / 0.08 : 1;
}

/* the ghost's pose for this frame: an expression from the sheet (idle, scared next to a beam, happy on the exit, a reaction),
   plus the lean and look of the move in progress */
function ghostPose(walkDir) {
  const p = neutralPose();
  let id = 'idle';
  let t = clock - idleSince;
  if (won) id = 'happy';
  else if (reaction) {
    const age = clock - reaction.t0;
    if (age < reaction.dur) { id = reaction.id; t = reaction.offset + age; } else reaction = null;
  } else if (!busy() && nextToBeam()) id = 'scared';
  const ex = EXPR[id];
  if (!walkDir) ex.pose(((t % ex.period) + ex.period) % ex.period, p);
  else {
    p.lean = walkDir[0] * 0.07;
    p.eyes.lx = walkDir[0] * 0.8;
    p.eyes.ly = walkDir[1] * 0.8;
  }
  return p;
}
function nextToBeam() {
  if (S.inside != null) return false;
  const { lit } = world.beams(S);
  return DIRS.some((d) => lit.has(world.id(S.ghost[0] + d[0], S.ghost[1] + d[1])));
}

/* how long the box of a move action slides (the rest of a push-out is the ghost popping back out) */
const slideTime = (a) => (a.eject ? a.dur - (EJECT_S - BOX_S) : a.dur);

/* a soft white streak from tile `from` to the point `to` (tiles), fading toward `from` */
function drawStreak(from, to, alpha) {
  if (!(alpha > 0)) return;
  const g = ctx.createLinearGradient(cx(from[0]), cy(from[1]), cx(to[0]), cy(to[1]));
  g.addColorStop(0, 'rgba(240, 240, 245, 0)');
  g.addColorStop(1, `rgba(240, 240, 245, ${0.35 * alpha})`);
  ctx.strokeStyle = g;
  ctx.lineCap = 'round';
  ctx.lineWidth = T * 0.3;
  ctx.beginPath();
  ctx.moveTo(cx(from[0]), cy(from[1]) - T * 0.1);
  ctx.lineTo(cx(to[0]), cy(to[1]) - T * 0.1);
  ctx.stroke();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, CW, CH);
  if (!world) return;
  const a = cur;
  const k = a ? clamp01(a.t / a.dur) : 1;
  const bump = a && a.m.type === 'bump';
  const bumpOut = bump && k >= BUMP.in && k < BUMP.home;
  const shown = bump ? (bumpOut ? a.hyp : a.before) : a ? (k < 0.5 ? a.before : a.after) : S;
  const beamState = a && a.eject ? (k < slideTime(a) / a.dur ? a.before : a.after) : shown;
  const bm = world.beams(beamState);
  const intro = clamp01((clock - levelT0 - 0.12) / 0.3);
  drawTiles(bm.lit);
  ctx.globalAlpha = intro;
  drawVeils();
  drawGatesSensors(bm, beamState);
  drawBeams(bm.segs);

  /* boxes, at their animated places */
  const base = a ? a.before : S;
  const insideId = bump ? (k >= BUMP.in + 0.02 && k < BUMP.home ? null : a.m.box) : a ? (a.m.type === 'possess' ? (k > 0.6 ? a.m.box : null) : a.m.type === 'leave' ? (k < 0.3 ? a.m.box : null) : a.eject ? (k < slideTime(a) / a.dur ? a.m.box : null) : a.after.inside) : S.inside;
  const shownBeams = world.beams(shown);
  const hit = shownBeams.hit;
  for (const b of base.boxes) {
    let X = cx(b.x);
    let Y = cy(b.y);
    let rot = 0;
    let scale = 1;
    let flip = 0;
    /* the way a tumbling mirror's corners flow: clockwise when it moves right or down */
    const flipDir = a && a.m.d ? (a.m.d[0] + a.m.d[1] > 0 ? 1 : -1) : 1;
    if (a && a.m.type === 'move' && a.m.box === b.id) {
      const b1 = a.after.boxes.find((z) => z.id === b.id);
      const q = ease(clamp01(a.t / slideTime(a)));
      X = cx(b.x + (b1.x - b.x) * q);
      Y = cy(b.y + (b1.y - b.y) * q);
    }
    let drawn = b;
    if (bump && a.m.box === b.id) {
      const hb = a.hyp.boxes.find((z) => z.id === b.id);
      const q = k < BUMP.in ? ease(k / BUMP.in) : k < BUMP.home ? 1 : 1 - ease((k - BUMP.home) / (1 - BUMP.home));
      X = cx(b.x + (hb.x - b.x) * q);
      Y = cy(b.y + (hb.y - b.y) * q);
      if (b.tumble) { flip = q; if (k >= BUMP.in && k < BUMP.home) { drawn = hb; flip = 0; } }
    }
    if (a && a.m.type === 'possess' && a.m.box === b.id && k > 0.6) {
      const j = (k - 0.6) / 0.4;
      scale = 1 + 0.08 * Math.sin(j * Math.PI * 3) * (1 - j);
    }
    const inside = insideId === b.id;
    const look = inside ? lastDir : [0, 0];
    /* a mirror's line starts fading just before the eyes appear (k 0.6), so the two never show together */
    const lineOff = inside || (a && a.m.type === 'possess' && a.m.box === b.id && k > 0.6 - 0.05 / POSSESS_S);
    /* a tumbling mirror's corners flow on their own time (FLOW_S), longer than the slide: they settle just after it lands */
    let flow = null;
    if (b.tumble && !bump) {
      const moving = a && a.m.type === 'move' && a.m.box === b.id;
      let f = flows.get(b.id);
      if (moving && (!f || f.from !== b.kind)) {
        const b1 = a.after.boxes.find((z) => z.id === b.id);
        f = b1.kind !== b.kind ? { from: b.kind, to: b1.kind, t0: clock, dir: flipDir } : null;
        if (f) flows.set(b.id, f); else flows.delete(b.id);
      }
      if (f) {
        const p = (clock - f.t0) / FLOW_S;
        /* done, undone, or the ghost has left (the mirror is shown in its new direction at once) */
        if (p >= 1 || (!moving && (b.kind !== f.to || !inside))) flows.delete(b.id);
        else flow = { p, from: f.from, to: f.to, dir: f.dir };
      }
    }
    /* the direction the mirror has when this animation ends (the line shows only that one, build 16: during a push-out,
       longer than the corners' flow, it showed the old direction and then jumped) */
    const endBox = a && !bump && a.after ? a.after.boxes.find((z) => z.id === b.id) : null;
    const lineKind = (endBox || drawn).kind;
    ctx.globalAlpha = intro;
    drawBox(drawn, X, Y, { inside, lineOff, lineKind, hit: hit.has(b.id), hitFrom: shownBeams.hitFrom.get(b.id), eyes: inside ? 1 : 0, lx: look[0], ly: look[1], open: blinkAt(clock), rot, flip, flipDir, flow, scale: scale * (0.85 + 0.15 * intro) });
  }
  ctx.globalAlpha = 1;
  if (won) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(0, 0, CW, CH);
  }

  /* leave choices */
  if (leaving && !a) {
    for (const [x, y] of leaveTiles()) {
      ctx.strokeStyle = `rgba(${MARK}, ${0.55 + 0.25 * Math.sin(clock * 5)})`;
      ctx.lineWidth = Math.max(1.5, T * 0.04);
      ctx.beginPath();
      ctx.arc(cx(x), cy(y), T * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /* the tap feedback (ring / square), under the ghost (2026-11-27, the user: it was drawn over it) */
  drawMarker();

  /* the ghost */
  const unit = T * 0.56;
  let gx = S.ghost[0];
  let gy = S.ghost[1];
  let pose;
  let visible = S.inside == null;
  if (bump) {
    const hb = a.hyp.boxes.find((z) => z.id === a.m.box);
    const land = a.hyp.ghost;
    pose = neutralPose();
    pose.ay = 0.7;
    if (k >= BUMP.in && k < BUMP.home) {
      /* the tile it would land on glows red under the light */
      const glow = clamp01((k - BUMP.in) / 0.08) * clamp01((BUMP.home - k) / 0.06) * (0.75 + 0.25 * Math.sin(clock * 14));
      const g = ctx.createRadialGradient(cx(land[0]), cy(land[1]), 0, cx(land[0]), cy(land[1]), T * 0.62);
      g.addColorStop(0, `rgba(${RED}, ${0.55 * glow})`);
      g.addColorStop(1, `rgba(${RED}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(cx(land[0]) - T, cy(land[1]) - T, 2 * T, 2 * T);
      ctx.strokeStyle = `rgba(${RED}, ${0.9 * glow})`;
      ctx.lineWidth = Math.max(1.5, T * 0.045);
      roundRect(cx(land[0]) - T * 0.43, cy(land[1]) - T * 0.43, T * 0.86, T * 0.86, T * 0.12);
      ctx.stroke();
    }
    if (k < BUMP.in + 0.02 || k >= BUMP.home) visible = false;
    else if (k < BUMP.out) {
      const q = (k - BUMP.in) / (BUMP.out - BUMP.in);
      gx = hb.x + (land[0] - hb.x) * ease(clamp01(q * 1.4));
      gy = hb.y + (land[1] - hb.y) * ease(clamp01(q * 1.4));
      pose.scale = 0.2 + 0.8 * ease(clamp01(q * 1.6));
      pose.alpha = clamp01(q * 4);
      pose.eyes.size = 1.4; pose.eyes.tall = 0.8;
      visible = true;
    } else if (k < BUMP.back) {
      gx = land[0];
      gy = land[1];
      EXPR.scared.pose(((k - BUMP.out) * a.dur + 0.4) % EXPR.scared.period, pose);
      pose.ay = 0.7;
      visible = true;
    } else {
      const q = ease((k - BUMP.back) / (BUMP.home - BUMP.back));
      gx = land[0] + (hb.x - land[0]) * q;
      gy = land[1] + (hb.y - land[1]) * q;
      pose.scale = 1 - 0.8 * q;
      pose.sy = 1 + 0.4 * Math.sin(Math.PI * q);
      pose.sx = 1 - 0.3 * Math.sin(Math.PI * q);
      pose.alpha = 1 - clamp01((q - 0.6) / 0.4);
      pose.eyes.lx = hb.x - land[0];
      pose.eyes.ly = hb.y - land[1];
      visible = true;
    }
  } else if (a) {
    const [fx, fy] = a.before.ghost;
    const [tx, ty] = a.after.ghost;
    if (a.m.type === 'step') {
      /* a walk is one glide (2026-11-27, the user: it went cell to cell): it speeds up on the first tile, keeps its speed
         between tiles and slows down on the last; a single step eases in and out */
      const more = queue.length > 0 && queue[0].m.type === 'step';
      const easeIn = (u) => u * u * (2 - u);
      const q = a.prevStep && more ? k : a.prevStep ? 1 - easeIn(1 - k) : more ? easeIn(k) : ease(k);
      gx = fx + (tx - fx) * q;
      gy = fy + (ty - fy) * q;
      pose = ghostPose(a.m.d);
      visible = true;
    } else if (a.m.type === 'possess') {
      const q = ease(clamp01(k / 0.75));
      gx = fx + (tx - fx) * q;
      gy = fy + (ty - fy) * q;
      pose = neutralPose();
      pose.ay = 0.7;
      pose.scale = 1 - 0.8 * q;
      pose.sy = 1 + 0.5 * Math.sin(Math.PI * q);
      pose.sx = 1 - 0.35 * Math.sin(Math.PI * q);
      pose.alpha = 1 - clamp01((k - 0.45) / 0.3);
      pose.eyes.lx = a.m.d[0];
      pose.eyes.ly = a.m.d[1];
      pose.shadow = 1 - q;
      visible = true;
    } else if (a.m.type === 'leave' || a.eject) {
      const t0 = a.eject ? Math.min(0.85, slideTime(a) / a.dur + 0.05) : 0;
      const q = clamp01((k - t0) / (1 - t0));
      const fb = a.eject ? a.after.boxes.find((z) => z.id === a.m.box) : null;
      const from = a.eject ? [fb.x, fb.y] : a.before.ghost;
      const to = a.after.ghost;
      gx = from[0] + (to[0] - from[0]) * ease(clamp01(q * 1.6));
      gy = from[1] + (to[1] - from[1]) * ease(clamp01(q * 1.6));
      pose = neutralPose();
      pose.ay = 0.7;
      const sp = 1 - Math.exp(-6 * q) * Math.cos(2 * Math.PI * 1.4 * q);
      pose.scale = 0.2 + 0.8 * sp;
      pose.alpha = clamp01(q * 4);
      pose.sy = 1 + 0.25 * Math.exp(-4 * q) * Math.sin(2 * Math.PI * 1.6 * q);
      if (a.eject) {
        pose.eyes.size = 1.35;
        pose.eyes.tall = 0.8;
        /* knocked out backwards: it leans away from the box, and a fading streak shows the way it was thrown */
        pose.lean = (to[0] - from[0]) * 0.18 * (1 - q);
        pose.rot = (to[0] - from[0]) * 0.12 * Math.sin(Math.PI * clamp01(q * 1.6));
        if (k >= t0) drawStreak(from, [gx, gy], 1 - q);
      }
      visible = k >= t0;
    } else {
      visible = false;
    }
  }
  ghostAt = [gx, gy];
  if (visible) {
    if (!pose) pose = ghostPose(null);
    pose.alpha *= intro;
    drawGhostShadow(ctx, cx(gx), cy(gy) + T * 0.4, unit, pose, clock);
    drawGameGhost(ctx, cx(gx), cy(gy) - T * 0.16, unit, pose, clock);
  }
}

/* ---------- the loop ---------- */
/* the type of the animation that just ended, while the queue runs on (a walk's steps glide into each other) */
let lastDoneType = null;
function advance(dt) {
  clock += dt;
  let left = dt;
  while (left > 0) {
    if (!cur) {
      if (!queue.length) break;
      cur = queue.shift();
      cur.prevStep = lastDoneType === 'step';
      if (cur.m.d) lastDir = cur.m.d;
      if (cur.m.type === 'possess') audio.possess();
      if (cur.eject) audio.pushOut();
      if (cur.m.type === 'bump') audio.pushOut();
    }
    if (cur.m.type === 'bump' && !cur.denied && (cur.t + left) / cur.dur >= BUMP.out) {
      cur.denied = true;
      audio.deny();
    }
    const need = cur.dur - cur.t;
    if (left >= need) {
      left -= need;
      cur.t = cur.dur;
      const done = cur;
      cur = null;
      lastDoneType = done.m.type;
      if (done.eject) reaction = { id: 'surprised', t0: clock - left, offset: 0.5, dur: 1.6 };
      const b0 = world.beams(done.before);
      const b1 = world.beams(done.after);
      if (b0.powered !== b1.powered) audio.gate(b1.powered);
      else if (b0.doorsOpen !== b1.doorsOpen) audio.gate(b1.doorsOpen);
      if (!queue.length) {
        lastDoneType = null;
        idleSince = clock;
        if (world.won(S) && !won) win();
      }
    } else {
      cur.t += left;
      left = 0;
    }
  }
  if (screen === 'play') render();
  else if (screen === 'home') renderHome();
}
function win() {
  won = true;
  const lv = LEVELS[levelIndex];
  progress.solved = progress.solved || {};
  progress.solved[lv.id] = true;
  saveProgress();
  audio.win();
  $('winName').textContent = lv.name;
  $('next').textContent = levelIndex + 1 < LEVELS.length ? 'Next level' : 'All levels';
  $('win').hidden = false;
}

let last = performance.now();
/* pause (ported from Gloam's main.js, build 76): leaving the page during a level pauses it; Resume brings back the game
   and the sound (on the iPhone the sound did not come back after leaving Safari). Only in a level (2026-11-26): on the
   start screen and the level select there is nothing to pause, and the first tap back rebuilds the sound anyway. */
let paused = false;
function setPaused(v) {
  if (paused === v) return;
  paused = v;
  document.body.classList.toggle('paused', v);
  if (v) audio.pause();
  else { last = performance.now(); audio.start(true); audio.unlock(); audio.unquiet(); setTimeout(() => audio.check(), 600); }
}
const autoPause = () => { if (!MANUAL && screen === 'play') setPaused(true); };
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
window.addEventListener('pagehide', autoPause);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('pauseLevels').addEventListener('click', () => { setPaused(false); setScreen('select'); });
/* the ghost on the pause card dozes (the sheet's Sleepy) */
const pauseCanvas = $('pauseGhost');
function renderPause(t) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = pauseCanvas.clientWidth;
  const h = pauseCanvas.clientHeight;
  if (!w) return;
  if (pauseCanvas.width !== Math.round(w * dpr)) { pauseCanvas.width = Math.round(w * dpr); pauseCanvas.height = Math.round(h * dpr); }
  const pc = pauseCanvas.getContext('2d');
  pc.setTransform(dpr, 0, 0, dpr, 0, 0);
  pc.clearRect(0, 0, w, h);
  const p = neutralPose();
  EXPR.sleepy.pose(t % EXPR.sleepy.period, p);
  drawGameGhost(pc, w / 2, h * 0.52, w * 0.5, p, t);
}
function tick(now) {
  if (paused) { last = now; renderPause(now / 1000); requestAnimationFrame(tick); return; }
  advance(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(tick);
}

/* ---------- screens: 'home' (start), 'select' (levels), 'play' ---------- */
function setScreen(name) {
  screen = name;
  $('home').hidden = name !== 'home';
  $('select').hidden = name !== 'select';
  const play = name === 'play';
  $('playBar').hidden = !play;
  $('win').hidden = !(play && won);
  if (name === 'select') buildSelect();
  if (name === 'home') idleSince = clock;
}
const solvedSet = () => progress.solved || {};
const maxSolved = () => Math.max(-1, ...LEVELS.map((l, i) => (solvedSet()[l.id] ? i : -1)));
/* levels open in order; the next two after the furthest solved one are always open, so a hard level can be skipped.
   Settings > Levels > All open (2026-11-27, the user: to check any level) opens them all; solved marks stay as they are.
   A testing aid: REMOVE IT BEFORE SHIPPING (the user, 2026-11-27; on the shipping checklist in CLAUDE.md and the roadmap) */
let unlockAll = (() => { try { return localStorage.getItem('ghost.unlockAll') === 'on'; } catch (e) { return false; } })();
const isOpen = (i) => unlockAll || i <= maxSolved() + 2;
const nextToPlay = () => { const i = LEVELS.findIndex((l, k) => !solvedSet()[l.id] && isOpen(k)); return i < 0 ? 0 : i; };
function startLevel(i) { setScreen('play'); loadLevel(i); }
/* leave the level in a short fade, then the next one comes in with its wave */
function goLevel(i) {
  if (MANUAL) { loadLevel(i); return; }
  canvas.style.transition = 'opacity 0.18s';
  canvas.style.opacity = '0';
  $('win').hidden = true;
  setTimeout(() => { loadLevel(i); canvas.style.opacity = '1'; }, 190);
}

/* the start screen: the ghost floating, looking around now and then */
const homeCanvas = $('homeGhost');
function renderHome() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = homeCanvas.clientWidth;
  const h = homeCanvas.clientHeight;
  if (homeCanvas.width !== Math.round(w * dpr)) { homeCanvas.width = Math.round(w * dpr); homeCanvas.height = Math.round(h * dpr); }
  const hc = homeCanvas.getContext('2d');
  hc.setTransform(dpr, 0, 0, dpr, 0, 0);
  hc.clearRect(0, 0, w, h);
  const t = clock - idleSince;
  const cycle = [['idle', 4], ['look', 5], ['idle', 4], ['happy', 2.4]];
  const total = cycle.reduce((a, c) => a + c[1], 0);
  let k = t % total;
  let id = 'idle';
  for (const [e, d] of cycle) { if (k < d) { id = e; break; } k -= d; }
  const p = neutralPose();
  EXPR[id].pose(k, p);
  drawGameGhost(hc, w / 2, h * 0.46, w * 0.36, p, clock);
}

/* the level select (2026-11-26, the user's pick over thumbnails): each chapter is a small room, each level one of its
   floor tiles: plain floor = open, warm = solved, a breathing ring = the next one, a black hole = locked */
function buildSelect() {
  const box = $('chapters');
  box.innerHTML = '';
  const solved = solvedSet();
  const next = nextToPlay();
  $('selectCount').textContent = `${LEVELS.filter((l) => solved[l.id]).length} of ${LEVELS.length} solved`;
  CHAPTERS.forEach((ch, ci) => {
    const from = LEVELS.findIndex((l) => l.id === ch.from);
    const to = ci + 1 < CHAPTERS.length ? LEVELS.findIndex((l) => l.id === CHAPTERS[ci + 1].from) : LEVELS.length;
    const h = document.createElement('h2');
    h.textContent = ch.name;
    const sub = document.createElement('p');
    sub.className = 'sub';
    sub.textContent = `${LEVELS.slice(from, to).filter((l) => solved[l.id]).length} of ${to - from} solved`;
    const room = document.createElement('div');
    room.className = 'room';
    for (let i = from; i < to; i++) {
      const lv = LEVELS[i];
      const b = document.createElement('button');
      b.className = 'tile' + (solved[lv.id] ? ' solved' : '') + (i === next ? ' next' : '') + (isOpen(i) ? '' : ' locked');
      b.textContent = i - from + 1;
      b.setAttribute('aria-label', lv.name);
      b.onclick = () => { audio.start(); if (isOpen(i)) startLevel(i); else audio.deny(); };
      room.append(b);
    }
    box.append(h, sub, room);
  });
}

/* ---------- input ---------- */
canvas.addEventListener('pointerdown', (ev) => {
  if (screen !== 'play') return;
  const x = Math.floor((ev.clientX - OX) / T);
  const y = Math.floor((ev.clientY - OY) / T);
  if (x < 0 || y < 0 || x >= world.W || y >= world.H) { audio.start(); if (leaving) leaving = false; return; }
  tapTile(x, y);
});
$('undo').onclick = undo;
$('restart').onclick = restart;
$('next').onclick = () => { audio.start(); if (levelIndex + 1 < LEVELS.length) goLevel(levelIndex + 1); else setScreen('select'); };
$('replay').onclick = restart;
$('winLevels').onclick = () => setScreen('select');
$('playBack').onclick = () => { audio.start(); setScreen('select'); };
$('playBtn').onclick = () => {
  audio.start();
  const i = LEVELS.findIndex((l) => l.id === progress.level);
  startLevel(i >= 0 && isOpen(i) && !solvedSet()[LEVELS[i].id] ? i : nextToPlay());
};
$('homeLevels').onclick = () => { audio.start(); setScreen('select'); };
$('selectBack').onclick = () => setScreen('home');

/* settings */
/* the audio module reads the saved setting itself; switching it on here at load would build the context outside a gesture */
let soundOn = (() => { try { return localStorage.getItem('ghost.sound') !== 'off'; } catch (e) { return true; } })();
function showSettings() {
  document.querySelectorAll('#soundSeg button').forEach((b) => { b.className = (b.dataset.sound === 'on') === soundOn ? 'on' : ''; });
  document.querySelectorAll('#unlockSeg button').forEach((b) => { b.className = (b.dataset.unlock === 'on') === unlockAll ? 'on' : ''; });
  $('resetProgress').textContent = 'Reset progress';
}
/* a gear on the start screen, the level select and in a level (the user, 2026-11-27); the copies draw the select's icon */
for (const id of ['gear', 'homeGear', 'playGear']) {
  if (id !== 'gear') $(id).innerHTML = $('gear').innerHTML;
  $(id).onclick = () => { showSettings(); $('settings').hidden = false; };
}
$('settingsClose').onclick = () => { $('settings').hidden = true; };
$('settings').onclick = (ev) => { if (ev.target === $('settings')) $('settings').hidden = true; };
document.querySelectorAll('#soundSeg button').forEach((b) => {
  b.onclick = () => {
    soundOn = b.dataset.sound === 'on';
    audio.setOn(soundOn);
    try { localStorage.setItem('ghost.sound', soundOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
    showSettings();
  };
});
document.querySelectorAll('#unlockSeg button').forEach((b) => {
  b.onclick = () => {
    unlockAll = b.dataset.unlock === 'on';
    try { localStorage.setItem('ghost.unlockAll', unlockAll ? 'on' : 'off'); } catch (e) { /* ignore */ }
    showSettings();
    buildSelect();
  };
});
/* two taps, no browser dialog (it would block the page) */
$('resetProgress').onclick = () => {
  const b = $('resetProgress');
  if (b.textContent !== 'Tap again to reset') { b.textContent = 'Tap again to reset'; return; }
  for (const k of Object.keys(progress)) delete progress[k];
  saveProgress();
  b.textContent = 'Progress reset';
  buildSelect();
};
$('buildInfo').textContent = 'build ' + BUILD;

/* ---------- start ---------- */
const startId = query.get('level');
loadLevel(Math.max(0, LEVELS.findIndex((l) => l.id === (startId || progress.level))));
layout();
setScreen(startId ? 'play' : 'home');
window.__game = {
  ready: true,
  get S() { return S; }, get world() { return world; }, get won() { return won; }, get busy() { return busy(); },
  get leaving() { return leaving; }, get level() { return LEVELS[levelIndex].id; }, get screen() { return screen; }, get sound() { return audio.info(); }, get paused() { return paused; },
  tapTile, undo, restart, advance, setScreen, loadLevel: (id) => loadLevel(LEVELS.findIndex((l) => l.id === id)),
  project: (x, y) => ({ x: cx(x), y: cy(y) }),
  /* the home-screen icon (tools/icons.mjs): the ghost on black, size px square, as a PNG data URL */
  icon(size) {
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, size, size);
    drawGameGhost(c, size / 2, size * 0.54, size * 0.42, neutralPose(), 0);
    return cv.toDataURL('image/png');
  },
};
$('status').textContent = '';
/* offline (build 29): sw.js keeps a copy of every file; it needs HTTPS (or localhost), plain http over the LAN has none */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (MANUAL) advance(0); else requestAnimationFrame(tick);
