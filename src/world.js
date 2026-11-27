/* The game's rules, with no screen (Node tests them: tools/solve.mjs). Ported from Flat Lab's src/world.js, rewritten
   for a flat grid seen from above.
   Level format (levels/<name>.js): { name, rows: [...] }, one string per row, top row first. Characters:
     '#' wall   '.' floor   ' ' nothing (outside the room)   'G' the ghost's start (on floor)   'B' a box (on floor)
     '/' '\' a mirror box (a box with a mirror across it, on floor; in a JS string the second one is written '\\')
     'E' the exit   '>' '<' '^' 'v' an emitter (a wall that shoots a beam that way)
     'O' a light sensor (a wall that a beam can reach)   'D' a gate (a floor tile, closed unless every sensor is lit)
     'Z' 'S' a tumbling mirror box, starting as '/' (Z) or '\' (S): it flips ('/' <-> '\') each time it moves a tile
     '*' ice (floor; a possessed box that moves onto it slides on until it leaves the ice or is stopped)
     '_' a pressure plate (floor; pressed while a box is on it)   'H' a door (closed unless every plate is pressed)
   Veils (ghost-only walls, 2026-11-22) are on the edges between tiles, listed apart: veils: [[x, y, 'R' | 'D'], ...] = the
   right / bottom side of tile (x, y).
   Rules:
     - A beam goes straight from its emitter until a wall, an emitter, a box or the edge of the board. A mirror box
       turns it a quarter ('/' sends a beam going right upwards, '\' sends it downwards) and it goes on.
     - Every box a beam reaches, mirror boxes too, is "hit".
     - Ice (2026-11-22): a possessed box keeps sliding the way it moved while it stands on ice and the next tile is free (a
       wall, a box, a veil or light stops it; it flips at each tile if it tumbles). The ghost floats: ice never moves it.
       If light stops the box, the ghost is pushed out onto the tile the box slid in from.
     - A tumbling mirror box flips its mirror every time it moves one tile (so its facing depends on the tile it is on).
     - A veil stops boxes only: a box never crosses it; the ghost floats through it and light goes through it.
     - Plates and doors (2026-11-22): a door is open while every plate of the level has a box on it (the ghost floats: it
       never presses a plate). A closed door is solid, for light too; an open door lets the ghost and light through.
       Boxes never stand in doors.
     - Gates are glass: light always goes through them. They are open while every sensor of the level is reached by a
       beam ("powered"); the ghost can cross an open gate (if it is not lit); boxes never stand on gates.
     - The ghost steps one tile in 4 directions onto floor or the exit, never onto a lit tile, a wall or a box.
     - Stepping into a box possesses it: the ghost is inside, and each move then moves the box one tile, onto floor,
       never onto a wall, an emitter, the exit or another box.
     - THE LIGHT PUSHES THE GHOST OUT OF A BOX: when a possessed box moves into a beam, the box stays there (it blocks
       the beam from there on) and the ghost is pushed back out to the tile the box came from. A box a beam hits cannot
       be possessed (until another box shades it). So the ghost can never ride a box across a beam.
     - Leaving: from inside a box, the ghost steps out to a neighbour of the box that it could stand on (not lit).
     - The ghost is never outside on a lit tile: beams only change when a box moves, and then the ghost is inside it.
       A move whose push-out would land the ghost in the light (a mirror can send the beam back onto the tile the box
       came from) cannot be made.
     - The ghost wins on the exit (outside a box).
   A state is { ghost: [x, y], inside: boxId | null, boxes: [{ id, x, y, kind }] } (kind 'box' | '/' | '\');
   inside a box, ghost = the box's tile. */

export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EMIT = { '>': [1, 0], '<': [-1, 0], 'v': [0, 1], '^': [0, -1] };

export function createWorld(level) {
  const rows = level.rows;
  const H = rows.length;
  const W = Math.max(...rows.map((r) => r.length));
  const ch = (x, y) => (x < 0 || y < 0 || y >= H || x >= rows[y].length ? ' ' : rows[y][x]);
  /* 'floor' | 'exit' | 'wall' | 'emitter' | 'void' */
  const tile = (x, y) => {
    const c = ch(x, y);
    if (c === '.' || c === 'G' || c === 'B' || c === '/' || c === '\\' || c === '_' || c === 'Z' || c === 'S' || c === '*') return 'floor';
    if (c === 'H') return 'door';
    if (c === 'E') return 'exit';
    if (c === 'D') return 'gate';
    if (c === 'O') return 'sensor';
    if (c === '#') return 'wall';
    if (EMIT[c]) return 'emitter';
    return 'void';
  };
  const emitters = [];
  const sensors = [];
  const gates = [];
  const plates = [];
  const doors = [];
  let ghost0 = null;
  let exit = null;
  const boxes0 = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = ch(x, y);
    if (EMIT[c]) emitters.push({ x, y, d: EMIT[c] });
    if (c === 'O') sensors.push([x, y]);
    if (c === 'D') gates.push([x, y]);
    if (c === '_') plates.push([x, y]);
    if (c === 'H') doors.push([x, y]);
    if (c === 'G') ghost0 = [x, y];
    if (c === 'E') exit = [x, y];
    if (c === 'B') boxes0.push([x, y, 'box']);
    if (c === '/' || c === '\\') boxes0.push([x, y, c]);
    if (c === 'Z' || c === 'S') boxes0.push([x, y, c === 'Z' ? '/' : '\\', true]);
  }
  if (!ghost0 || !exit) throw new Error(`level ${level.name}: needs a G and an E`);

  const id = (x, y) => y * W + x;
  const ice = new Set();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (ch(x, y) === '*') ice.add(id(x, y));
  const onIce = (x, y) => ice.has(id(x, y));
  /* the veils as a set of edges 'a|b' (a < b, tile ids) */
  const veils = (level.veils || []).map(([x, y, side]) => [x, y, side]);
  const veilSet = new Set(veils.map(([x, y, side]) => { const a = id(x, y); const b = side === 'R' ? id(x + 1, y) : id(x, y + 1); return `${Math.min(a, b)}|${Math.max(a, b)}`; }));
  const veiled = (x, y, nx, ny) => { const a = id(x, y); const b = id(nx, ny); return veilSet.has(`${Math.min(a, b)}|${Math.max(a, b)}`); };
  const boxAt = (st, x, y) => st.boxes.find((b) => b.x === x && b.y === y) || null;
  /* doors are open while every plate has a box on it */
  const pressed = (st) => plates.length > 0 && plates.every(([x, y]) => boxAt(st, x, y));
  /* where light goes on (floor, exit, gates, open doors) */
  const lightOpen = (x, y, doorsOpen) => { const t = tile(x, y); return t === 'floor' || t === 'exit' || t === 'gate' || (t === 'door' && doorsOpen); };

  /* the beams now: lit = set of tile ids; hit = the ids of the boxes a beam reaches; segs = one per emitter for drawing,
     { points: [[x, y], ...] in tiles (a tile's centre is x + 0.5), end: 'wall' | 'box' | 'edge' | 'loop' | 'sensor' };
     sensorsLit = set of tile ids of the sensors reached; powered = the level has sensors and all are reached;
     hitFrom = Map box id -> the directions the beams reaching it were going (for drawing the lit face) */
  const turn = (kind, [dx, dy]) => (kind === '/' ? [-dy, -dx] : [dy, dx]);
  /* beams depend only on where the boxes are: one trace per arrangement, kept (the solver asks for the same ones often) */
  const beamCache = new Map();
  function beams(st) {
    const k = st.boxes.map((b) => b.x + ',' + b.y + b.kind).join(';');
    let r = beamCache.get(k);
    if (!r) {
      if (beamCache.size > 200000) beamCache.clear();
      r = trace(st);
      beamCache.set(k, r);
    }
    return r;
  }
  function trace(st) {
    const lit = new Set();
    const hit = new Set();
    const segs = [];
    const sensorsLit = new Set();
    const hitFrom = new Map();
    const doorsOpen = pressed(st);
    const open = (x, y) => lightOpen(x, y, doorsOpen);
    for (const e of emitters) {
      let x = e.x;
      let y = e.y;
      let d = e.d;
      let end = 'edge';
      const points = [[x + 0.5 + d[0] * 0.5, y + 0.5 + d[1] * 0.5]];
      const seen = new Set();
      for (;;) {
        const nx = x + d[0];
        const ny = y + d[1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !open(nx, ny)) {
          end = nx < 0 || ny < 0 || nx >= W || ny >= H ? 'edge' : tile(nx, ny) === 'sensor' ? 'sensor' : 'wall';
          if (end === 'sensor') sensorsLit.add(id(nx, ny));
          points.push([x + 0.5 + d[0] * 0.5, y + 0.5 + d[1] * 0.5]);
          break;
        }
        const b = boxAt(st, nx, ny);
        if (b) { hit.add(b.id); if (!hitFrom.has(b.id)) hitFrom.set(b.id, []); hitFrom.get(b.id).push(d); }
        if (b && b.kind === 'box') {
          end = 'box';
          points.push([nx + 0.5 - d[0] * 0.4, ny + 0.5 - d[1] * 0.4]);
          break;
        }
        const k = `${nx},${ny},${d}`;
        if (seen.has(k)) { end = 'loop'; points.push([nx + 0.5, ny + 0.5]); break; }
        seen.add(k);
        x = nx;
        y = ny;
        if (b) { points.push([x + 0.5, y + 0.5]); d = turn(b.kind, d); } else lit.add(id(x, y));
      }
      segs.push({ points, end, from: [e.x, e.y], d: e.d });
    }
    const powered = sensors.length > 0 && sensors.every(([x, y]) => sensorsLit.has(id(x, y)));
    return { lit, hit, hitFrom, segs, sensorsLit, powered, doorsOpen };
  }

  const ghostCan = (st, bm, x, y) => {
    const t = tile(x, y);
    return (t === 'floor' || t === 'exit' || (t === 'gate' && bm.powered) || (t === 'door' && bm.doorsOpen)) && !boxAt(st, x, y) && !bm.lit.has(id(x, y));
  };
  const boxCan = (st, x, y) => tile(x, y) === 'floor' && !boxAt(st, x, y);

  /* every move from a state: { type: 'step' | 'possess' | 'move' | 'leave', d, to: [x, y], box? } */
  function moves(st, bm = beams(st)) {
    const { hit } = bm;
    const out = [];
    const [gx, gy] = st.ghost;
    for (const d of DIRS) {
      const x = gx + d[0];
      const y = gy + d[1];
      if (st.inside == null) {
        const b = boxAt(st, x, y);
        if (b) { if (!hit.has(b.id)) out.push({ type: 'possess', d, to: [x, y], box: b.id }); }
        else if (ghostCan(st, bm, x, y)) out.push({ type: 'step', d, to: [x, y] });
      } else {
        if (boxCan(st, x, y) && !veiled(gx, gy, x, y)) {
          const m = { type: 'move', d, to: [x, y], box: st.inside };
          if (safe(st, m)) out.push(m);
        }
        if (ghostCan(st, bm, x, y)) out.push({ type: 'leave', d, to: [x, y], box: st.inside });
      }
    }
    return out;
  }

  const start = () => ({ ghost: [...ghost0], inside: null, boxes: boxes0.map(([x, y, kind, tumble], i) => (tumble ? { id: i, x, y, kind, tumble: true } : { id: i, x, y, kind })) });
  if (beams(start()).lit.has(id(...ghost0))) throw new Error(`level ${level.name}: the ghost starts in the light`);
  const copy = (st) => ({ ghost: [...st.ghost], inside: st.inside, boxes: st.boxes.map((b) => ({ ...b })) });
  function apply(st, m) {
    const o = copy(st);
    if (m.type === 'possess') o.inside = m.box;
    if (m.type === 'leave') o.inside = null;
    o.ghost = [...m.to];
    if (m.type === 'move') {
      const b = o.boxes.find((q) => q.id === m.box);
      let from = [b.x, b.y];
      const step = (x, y) => {
        from = [b.x, b.y];
        b.x = x;
        b.y = y;
        if (b.tumble) b.kind = b.kind === '/' ? '\\' : '/';
        return beams(o).hit.has(b.id);
      };
      let hitNow = step(m.to[0], m.to[1]);
      while (!hitNow && onIce(b.x, b.y)) {
        const nx = b.x + m.d[0];
        const ny = b.y + m.d[1];
        if (!boxCan(o, nx, ny) || veiled(b.x, b.y, nx, ny)) break;
        hitNow = step(nx, ny);
      }
      o.ghost = [b.x, b.y];
      if (hitNow) { o.inside = null; o.ghost = from; }
    }
    return o;
  }
  const won = (st) => st.inside == null && st.ghost[0] === exit[0] && st.ghost[1] === exit[1];
  /* one key per distinct situation (boxes are alike, so their order does not matter) */
  const key = (st) => st.ghost.join(',') + (st.inside == null ? '' : '*') + '|' + st.boxes.map((b) => b.x + ',' + b.y + b.kind).sort().join(';');
  /* a box move is allowed unless it would push the ghost out onto a lit tile */
  function safe(st, m) {
    const o = apply(st, m);
    return o.inside != null || ghostCan(o, beams(o), ...o.ghost);
  }

  /* the box moves refused only because the push-out would land the ghost in the light (the game shows why) */
  function refused(st) {
    if (st.inside == null) return [];
    const [gx, gy] = st.ghost;
    const out = [];
    for (const d of DIRS) {
      const x = gx + d[0];
      const y = gy + d[1];
      if (!boxCan(st, x, y) || veiled(gx, gy, x, y)) continue;
      const m = { type: 'move', d, to: [x, y], box: st.inside };
      if (!safe(st, m)) out.push(m);
    }
    return out;
  }

  /* the shortest walk (steps only) from the ghost to [x, y], as a list of moves; null if there is none */
  function path(st, to) {
    if (st.inside != null) return null;
    const bm = beams(st);
    if (!ghostCan(st, bm, to[0], to[1])) return null;
    const prev = new Map([[id(...st.ghost), null]]);
    const q = [st.ghost];
    while (q.length) {
      const c = q.shift();
      if (c[0] === to[0] && c[1] === to[1]) break;
      for (const d of DIRS) {
        const n = [c[0] + d[0], c[1] + d[1]];
        const k = id(...n);
        if (!prev.has(k) && ghostCan(st, bm, n[0], n[1])) { prev.set(k, { from: c, d }); q.push(n); }
      }
    }
    if (!prev.has(id(...to))) return null;
    const list = [];
    for (let c = to; prev.get(id(...c)); c = prev.get(id(...c)).from) list.unshift({ type: 'step', d: prev.get(id(...c)).d, to: c });
    return list;
  }
  /* the moves that take the possessed box to [tx, ty] in a straight line (one move per tile, or fewer when it slides on
     ice); null if it cannot end exactly there (blocked, slides past, or the light stops it before) */
  function boxPlan(st, tx, ty) { const r = boxTry(st, tx, ty); return r && !r.refused ? r.list : null; }
  /* as boxPlan, but when the way is cut by a refused move (see refused), { list: the moves before it, refused: that move }.
     With overshoot (the game's taps, 2026-11-27), a box that slides past [tx, ty] on ice is not refused: the list ends
     with that slide, so the player sees the box slide on until something stops it. */
  function boxTry(st, tx, ty, overshoot = false) {
    if (st.inside == null) return null;
    let s = st;
    const list = [];
    for (let guard = 0; guard < W + H; guard++) {
      const b = s.boxes.find((q) => q.id === st.inside);
      if (b.x === tx && b.y === ty) return list.length ? { list } : null;
      if (s.inside == null) return null;
      const d = [Math.sign(tx - b.x), Math.sign(ty - b.y)];
      if ((d[0] && d[1]) || (!d[0] && !d[1])) return null;
      const m = moves(s).find((q) => q.type === 'move' && q.d[0] === d[0] && q.d[1] === d[1]);
      if (!m) {
        const r = refused(s).find((q) => q.d[0] === d[0] && q.d[1] === d[1]);
        return r ? { list, refused: r } : null;
      }
      list.push(m);
      s = apply(s, m);
      const nb = s.boxes.find((q) => q.id === st.inside);
      if ((tx - nb.x) * d[0] < 0 || (ty - nb.y) * d[1] < 0) return overshoot ? { list } : null;
    }
    return null;
  }
  /* did this move push the ghost out of its box? */
  const pushedOut = (before, after, m) => m.type === 'move' && before.inside != null && after.inside == null;

  return { level, W, H, tile, emitters, sensors, gates, plates, doors, veils, veiled, ice, onIce, exit, boxAt, beams, moves, start, copy, apply, won, key, path, boxPlan, boxTry, refused, pushedOut, ghostCan, id };
}
