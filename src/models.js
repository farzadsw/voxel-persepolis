// Hero voxel models: meshed once at fine voxel size, drawn as InstancedMesh.
// Local frame: origin at the model's ground centre, +Y up, +X = "front" where relevant.
import { Sculpt } from './voxel.js';
import { PAL } from './palette.js';
import { hash3, mulberry32 } from './noise.js';

const TAU = Math.PI * 2;

// --- column ---------------------------------------------------------------
// opts: h (total m), r (shaft radius m), base: 'square'|'bell', capital: 'bull'|'lion'|'human',
//       composite (Apadana volute capital), fluted, shaft (palette id), s (voxel size)
export function column(opts) {
  const s = opts.s ?? 0.16;
  const m = (v) => v / s;
  const S = new Sculpt(s);
  const stone = opts.stone ?? PAL.limestone;
  const shaftCol = opts.shaft ?? stone;
  const r = m(opts.r ?? 0.8);
  const cs = opts.cap ?? 1; // capital scale
  const bs = (opts.baseW ?? 2.6) / 2.6; // base scale
  let j = 0;
  // base
  if (opts.base === 'square') {
    const a = m(opts.baseW ?? 2.6) / 2;
    S.box(-a, 0, -a, a, m(0.5 * bs), a, PAL.limestoneDark);
    S.box(-a * 0.82, m(0.5 * bs), -a * 0.82, a * 0.82, m(1.0 * bs), a * 0.82, stone);
    j = Math.round(m(1.0 * bs));
    const th = Math.max(1, Math.round(m(0.55 * bs)));
    S.cyl(0, 0, j, j + th, (jj) => r * 1.32 - ((jj - j) / th) * r * 0.2, PAL.limestone2);
    j += th;
  } else {
    // bell base: inverted bell with fluting (petals)
    const bh = Math.round(m(opts.bellH ?? 1.6));
    S.cyl(0, 0, 0, Math.round(m(0.25)), r * 1.85, PAL.limestoneDark);
    S.cyl(0, 0, Math.round(m(0.25)), bh, (jj) => {
      const t = (jj - m(0.25)) / (bh - m(0.25));
      return r * (1.8 - 0.75 * Math.pow(t, 0.7));
    }, (i, jj, k, dx, dz) => {
      const ang = Math.atan2(dz, dx);
      return Math.floor(((ang + Math.PI) / TAU) * 32) % 2 ? stone : PAL.limestone2;
    });
    j = bh;
    S.cyl(0, 0, j, j + Math.round(m(0.35)), r * 1.15, PAL.limestone2);
    j += Math.round(m(0.35));
  }
  // capital height budget
  const capH = opts.composite ? 1.165 + 1.445 + 3.13 + 2.1 : 2.1 * cs;
  const shaftTop = Math.round(m(opts.h - capH));
  const flutes = opts.fluted === false ? 0 : 28;
  S.cyl(0, 0, j, shaftTop, (jj) => r * (1 - 0.06 * (jj - j) / (shaftTop - j)), (i, jj, k, dx, dz) => {
    if (!flutes) return shaftCol;
    const dist = Math.hypot(dx, dz);
    const rr = r * (1 - 0.06 * (jj - j) / (shaftTop - j));
    const ang = Math.atan2(dz, dx);
    const f = Math.floor(((ang + Math.PI) / TAU) * flutes) % 2;
    if (f && dist > rr - 0.9) return 0; // flute groove
    return f ? PAL.limestoneDark : shaftCol;
  });
  j = shaftTop;
  if (opts.composite) {
    // drooping leaves (bell, wider at bottom edge)
    const d1 = Math.round(m(1.165));
    S.cyl(0, 0, j, j + d1, (jj) => r * (1.05 + 0.45 * (1 - (jj - j) / d1)), (i, jj, k, dx, dz) =>
      Math.floor(((Math.atan2(dz, dx) + Math.PI) / TAU) * 16) % 2 ? PAL.limestone2 : stone);
    j += d1;
    // rising leaves (calyx opening upward)
    const d2 = Math.round(m(1.445));
    S.cyl(0, 0, j, j + d2, (jj) => r * (0.95 + 0.5 * ((jj - j) / d2)), (i, jj, k, dx, dz) =>
      Math.floor(((Math.atan2(dz, dx) + Math.PI) / TAU) * 12) % 2 ? stone : PAL.limestone2);
    j += d2;
    // volute block with double scrolls on the front/back faces
    const d3 = Math.round(m(3.13));
    const bw = m(0.75), bd = m(0.62);
    S.box(-bw, j, -bd, bw, j + d3, bd, stone);
    for (const sx of [-1, 1]) {
      for (const [cy] of [[j + m(0.55)], [j + d3 - m(0.55)]]) {
        // scroll: horizontal cylinder along Z, at the sides
        for (let k = -bd - 1; k <= bd + 1; k++)
          for (let a = 0; a < 40; a++) {
            const ang = (a / 40) * TAU;
            for (let rr = 1; rr < m(0.55); rr += 0.7) {
              const ii = sx * (bw + m(0.35)) + Math.cos(ang) * rr;
              const jj = cy + Math.sin(ang) * rr;
              const spiral = (rr / m(0.55) + ang / TAU) % 1 < 0.5;
              S.set(Math.round(ii), Math.round(jj), k, spiral ? PAL.limestoneDark : stone);
            }
          }
      }
      // vertical band between the scrolls
      S.box(sx > 0 ? bw : -bw - m(0.25), j + m(0.9), -bd, sx > 0 ? bw + m(0.25) : -bw, j + d3 - m(0.9), bd, PAL.limestone2);
    }
    // gold rosettes on the volute block
    for (const kk of [-bd - 1, bd]) for (let q = 0; q < 3; q++) S.box(-1, j + m(0.9) + q * m(0.6), kk, 2, j + m(0.9) + q * m(0.6) + 2, kk + 1, PAL.gold);
    j += d3;
  }
  // impost: addorsed protomes (bulls / lions / human-headed bulls) along X
  protomes(S, s / cs, j, opts.capital ?? 'bull', stone);
  return S.geometry([0, 0, 0]);
}

function protomes(S, s, j0, kind, stone) {
  const m = (v) => v / s;
  const H = m(2.1);
  // saddle block where the beam rests
  S.box(-m(0.7), j0, -m(0.55), m(0.7), j0 + H * 0.78, m(0.55), stone);
  for (const sx of [-1, 1]) {
    const X = (v) => sx * m(v);
    // body / chest
    S.ell(X(1.15), j0 + m(1.05), 0, m(1.1), m(0.95), m(0.62), stone);
    // folded forelegs
    S.box(Math.min(X(1.5), X(2.3)), j0, -m(0.5), Math.max(X(1.5), X(2.3)), j0 + m(0.35), -m(0.15), PAL.limestone2);
    S.box(Math.min(X(1.5), X(2.3)), j0, m(0.15), Math.max(X(1.5), X(2.3)), j0 + m(0.35), m(0.5), PAL.limestone2);
    if (kind === 'lion') {
      // mane + head with open jaws
      S.ell(X(1.85), j0 + m(1.45), 0, m(0.7), m(0.75), m(0.7), (i, j, k) => (hash3(i, j, k) > 0.5 ? PAL.limestoneDark : PAL.limestone2));
      S.ell(X(2.4), j0 + m(1.35), 0, m(0.45), m(0.42), m(0.4), stone);
      S.box(Math.min(X(2.65), X(2.95)), j0 + m(1.0), -m(0.22), Math.max(X(2.65), X(2.95)), j0 + m(1.2), m(0.22), PAL.limestone2);
      S.box(Math.min(X(2.65), X(2.95)), j0 + m(1.3), -m(0.24), Math.max(X(2.65), X(2.95)), j0 + m(1.5), m(0.24), stone);
      S.set(Math.round(X(2.62)), Math.round(j0 + m(1.6)), Math.round(m(0.22)), PAL.gold).set(Math.round(X(2.62)), Math.round(j0 + m(1.6)), Math.round(-m(0.25)), PAL.gold);
    } else {
      // neck + head
      S.ell(X(2.0), j0 + m(1.45), 0, m(0.55), m(0.55), m(0.42), stone);
      S.ell(X(2.5), j0 + m(1.3), 0, m(0.42), m(0.4), m(0.34), stone);
      S.ell(X(2.85), j0 + m(1.12), 0, m(0.22), m(0.24), m(0.27), PAL.limestone2);
      if (kind === 'human') {
        S.box(Math.min(X(2.6), X(2.95)), j0 + m(0.6), -m(0.22), Math.max(X(2.6), X(2.95)), j0 + m(1.05), m(0.22), PAL.basalt2); // beard
        S.cyl(X(2.45), 0, Math.round(j0 + m(1.6)), Math.round(j0 + m(2.1)), m(0.3), PAL.gold); // crown
      } else {
        // horns + ears (gold)
        for (const sz of [-1, 1]) {
          S.box(Math.min(X(2.35), X(2.5)), j0 + m(1.65), sz * m(0.3), Math.max(X(2.35), X(2.5)) + 1, j0 + m(2.0), sz * m(0.3) + sz, PAL.gold);
          S.box(Math.min(X(2.2), X(2.3)), j0 + m(1.5), sz * m(0.42), Math.max(X(2.2), X(2.3)) + 1, j0 + m(1.62), sz * m(0.42) + sz, PAL.limestone2);
        }
      }
      // gold collar
      S.ell(X(1.75), j0 + m(1.25), 0, m(0.18), m(0.7), m(0.58), PAL.gold, (i, j, k) => true);
      S.ell(X(1.75), j0 + m(1.25), 0, m(0.14), m(0.6), m(0.5), stone);
    }
  }
}

// --- lamassu / gate bull ----------------------------------------------------
// facing +X; ~6 m long, 6 m tall, attached at -Z side (the jamb)
export function lamassu(human = true) {
  const s = 0.18; const m = (v) => v / s;
  const S = new Sculpt(s);
  const st = PAL.basalt, st2 = PAL.basalt2, dk = PAL.basaltPolish;
  // plinth
  S.box(-m(3.3), 0, -m(1.1), m(3.3), m(0.9), m(0.9), PAL.limestoneDark);
  const by = m(0.9);
  // legs (5-legged convention: two front from the front, four from the side)
  const legs = [[2.2, -0.45], [2.2, 0.45], [1.5, 0.45], [-2.1, 0.45], [-2.1, -0.45], [-1.4, 0.45]];
  for (const [lx, lz] of legs) {
    S.box(m(lx - 0.32), by, m(lz - 0.25), m(lx + 0.32), by + m(2.1), m(lz + 0.25), st);
    S.box(m(lx - 0.38), by, m(lz - 0.3), m(lx + 0.38), by + m(0.35), m(lz + 0.3), dk); // hooves
  }
  // body
  S.ell(0, by + m(3.0), 0, m(2.9), m(1.15), m(0.85), st);
  S.ell(m(1.6), by + m(3.2), 0, m(1.25), m(1.25), m(0.9), st);
  // belly curls
  for (let x = -2.2; x < 2.0; x += 0.45) S.box(m(x), by + m(2.0), m(0.62), m(x + 0.25), by + m(2.25), m(0.9), st2);
  // wings: rising along the side and back, feather rows
  for (let row = 0; row < 7; row++) {
    const y0 = by + m(3.3 + row * 0.42);
    const x0 = m(1.6 - row * 0.15), x1 = m(-2.8 + row * 0.25 - (row > 4 ? (row - 4) * 0.4 : 0));
    for (const z of [m(0.82), m(-0.82)]) {
      S.box(Math.min(x0, x1), y0, z - 1, Math.max(x0, x1), y0 + m(0.36), z + 1, row % 2 ? st2 : st);
    }
    S.box(Math.min(x0, x1), y0, -m(0.82), Math.max(x0, x1), y0 + m(0.36), m(0.82), row % 2 ? st2 : st);
  }
  // tail
  S.box(-m(3.1), by + m(1.2), -m(0.15), -m(2.8), by + m(3.2), m(0.15), st2);
  if (human) {
    // human head: face, curled beard, horned tiara
    const hx = m(2.6), hy = by + m(4.5);
    S.ell(hx, hy, 0, m(0.55), m(0.65), m(0.55), st);
    S.box(hx + m(0.2), hy - m(1.6), -m(0.45), hx + m(0.75), hy - m(0.25), m(0.45), dk);
    for (let q = 0; q < 6; q++) S.box(hx + m(0.75), hy - m(1.55) + q * m(0.22), -m(0.45), hx + m(0.82), hy - m(1.45) + q * m(0.22), m(0.45), st2);
    S.box(hx - m(0.3), hy - m(0.4), -m(0.6), hx + m(0.3), hy + m(0.2), m(0.6), dk); // hair locks
    S.cyl(hx, 0, Math.round(hy + m(0.5)), Math.round(hy + m(1.4)), m(0.55), st2);
    S.cyl(hx, 0, Math.round(hy + m(0.6)), Math.round(hy + m(0.8)), m(0.6), PAL.gold);
    S.cyl(hx, 0, Math.round(hy + m(1.4)), Math.round(hy + m(1.55)), m(0.62), PAL.goldDark);
    S.set(Math.round(hx + m(0.52)), Math.round(hy + m(0.1)), Math.round(m(0.2)), PAL.white).set(Math.round(hx + m(0.52)), Math.round(hy + m(0.1)), Math.round(-m(0.2)), PAL.white);
  } else {
    // bull head
    const hx = m(2.75), hy = by + m(3.9);
    S.ell(hx, hy, 0, m(0.75), m(0.6), m(0.5), st);
    S.ell(hx + m(0.6), hy - m(0.25), 0, m(0.35), m(0.35), m(0.4), st2);
    for (const sz of [-1, 1]) S.box(hx - m(0.2), hy + m(0.4), sz * m(0.35), hx + m(0.2), hy + m(1.0), sz * m(0.6), PAL.gold);
  }
  return S.geometry([0, 0, 0]);
}

// --- fire altar / brazier ---------------------------------------------------
export function brazier() {
  const s = 0.1; const m = (v) => v / s;
  const S = new Sculpt(s);
  S.box(-m(0.6), 0, -m(0.6), m(0.6), m(0.2), m(0.6), PAL.limestoneDark);
  S.box(-m(0.45), m(0.2), -m(0.45), m(0.45), m(0.35), m(0.45), PAL.limestone);
  S.box(-m(0.25), m(0.35), -m(0.25), m(0.25), m(1.0), m(0.25), PAL.limestone);
  S.box(-m(0.4), m(1.0), -m(0.4), m(0.4), m(1.12), m(0.4), PAL.limestone2);
  S.box(-m(0.52), m(1.12), -m(0.52), m(0.52), m(1.35), m(0.52), PAL.limestone);
  S.box(-m(0.42), m(1.25), -m(0.42), m(0.42), m(1.35), m(0.42), PAL.ash);
  // bronze rim
  S.box(-m(0.55), m(1.35), -m(0.55), m(0.55), m(1.4), m(0.55), PAL.bronze);
  S.box(-m(0.45), m(1.35), -m(0.45), m(0.45), m(1.4), m(0.45), 0);
  S.box(-m(0.35), m(1.3), -m(0.35), m(0.35), m(1.38), m(0.35), PAL.ember);
  return S.geometry([0, 0, 0]);
}

export function flame() {
  const S = new Sculpt(0.1);
  S.box(-2, 0, -2, 2, 3, 2, PAL.fire);
  S.box(-1, 3, -1, 2, 6, 1, PAL.fire);
  S.box(-1, 0, -1, 1, 4, 1, PAL.fireCore);
  S.box(0, 6, 0, 1, 8, 1, PAL.fireCore);
  return S.geometry([0, 0, 0]);
}

// --- vegetation -------------------------------------------------------------
export function cypress(seed = 1) {
  const s = 0.25; const rnd = mulberry32(seed);
  const S = new Sculpt(s);
  const H = 48; // 12 m
  S.cyl(0, 0, 0, 5, 0.9, PAL.trunk);
  for (let j = 3; j < H; j++) {
    const t = (j - 3) / (H - 3);
    const r = 3.4 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.62 + 0.12)), 0.8) * (1 - t * 0.55) + 0.4;
    for (let i = -5; i <= 5; i++) for (let k = -5; k <= 5; k++) {
      const d = Math.hypot(i + 0.5, k + 0.5);
      if (d > r) continue;
      if (d > r - 1 && rnd() < 0.12) continue;
      const h = hash3(i, j, k + seed * 7);
      S.set(i, j, k, h > 0.7 ? PAL.cypress3 : h > 0.3 ? PAL.cypress : PAL.cypress2);
    }
  }
  S.set(0, H, 0, PAL.cypress3);
  return S.geometry([0, 0, 0]);
}

export function fruitTree(kind = 'pomegranate', seed = 1) {
  const s = 0.3; const rnd = mulberry32(seed * 13 + 1);
  const S = new Sculpt(s);
  const fig = kind === 'fig';
  const th = fig ? 5 : 4;
  S.box(-1, 0, -1, 1, th, 1, PAL.trunk);
  const rx = fig ? 7.5 : 5.5, ry = fig ? 4.5 : 4.5;
  const cy = th + ry * 0.8;
  for (let i = -rx; i <= rx; i++) for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let k = -rx; k <= rx; k++) {
    const d = (i * i) / (rx * rx) + ((j - cy) * (j - cy)) / (ry * ry) + (k * k) / (rx * rx);
    const n = hash3(i + seed, j, k);
    if (d > 1 - (((i * 7 + k * 13 + j * 3) & 7) === 0 ? 0.25 : 0)) continue;
    let id = fig ? (n > 0.6 ? PAL.figLeaf : n > 0.25 ? PAL.leaf : PAL.leafDark) : (n > 0.6 ? PAL.leaf2 : n > 0.25 ? PAL.leaf : PAL.leafDark);
    if (d > 0.75 && rnd() < (fig ? 0.05 : 0.1)) id = fig ? PAL.fig : PAL.pomegranate;
    S.set(i, j, k, id);
  }
  return S.geometry([0, 0, 0]);
}

export function scrub(seed = 1) {
  const S = new Sculpt(0.3); const rnd = mulberry32(seed * 31 + 5);
  const n = 2 + Math.floor(rnd() * 2);
  for (let q = 0; q < n; q++) {
    const cx = (rnd() - 0.5) * 4, cz = (rnd() - 0.5) * 4;
    S.ell(cx, 1.1 + rnd() * 0.6, cz, 1.4 + rnd(), 1.1 + rnd() * 0.6, 1.4 + rnd(), (i, j, k) => {
      const h = hash3(i, j, k + seed);
      return h > 0.66 ? PAL.scrub : h > 0.33 ? PAL.scrub2 : PAL.scrubDry;
    });
  }
  return S.geometry([0, 0, 0]);
}

// --- vehicles (face +X) -----------------------------------------------------
function horse(S, x, z, col) {
  const s = S.g.size; const m = (v) => v / s;
  S.box(x - m(0.8), m(0.85), z - m(0.22), x + m(0.75), m(1.45), z + m(0.22), col);
  for (const [lx, lz] of [[-0.65, -0.15], [-0.65, 0.15], [0.55, -0.15], [0.55, 0.15]])
    S.box(x + m(lx) - 1, 0, z + m(lz) - 1, x + m(lx) + 1, m(0.9), z + m(lz) + 1, col);
  S.box(x + m(0.6), m(1.3), z - m(0.15), x + m(0.95), m(1.95), z + m(0.15), col);
  S.box(x + m(0.85), m(1.7), z - m(0.14), x + m(1.3), m(1.95), z + m(0.14), col);
  S.box(x + m(0.45), m(1.45), z - 1, x + m(0.85), m(2.05), z + 1, PAL.black); // mane
  S.box(x - m(0.95), m(0.9), z - 1, x - m(0.8), m(1.4), z + 1, PAL.black); // tail
}

export function horseModel() {
  const S = new Sculpt(0.15);
  horse(S, 0, 0, PAL.horse);
  return S.geometry([0, 0, 0]);
}

export function chariot() {
  const s = 0.15; const m = (v) => v / s;
  const S = new Sculpt(s);
  horse(S, m(1.9), -m(0.4), PAL.horse);
  horse(S, m(1.9), m(0.4), PAL.horseWhite);
  S.box(m(0.6), m(1.0), -1, m(2.8), m(1.15), 1, PAL.timber); // pole
  // car
  S.box(-m(0.6), m(0.55), -m(0.6), m(0.4), m(1.25), m(0.6), PAL.crimson);
  S.box(-m(0.6), m(1.15), -m(0.62), m(0.4), m(1.25), m(0.62), PAL.gold);
  S.box(-m(0.5), m(0.6), -m(0.5), m(0.3), m(1.3), m(0.5), 0);
  S.box(-m(0.5), m(0.55), -m(0.5), m(0.3), m(0.65), m(0.5), PAL.timber);
  for (const sz of [-1, 1]) {
    for (let a = 0; a < 48; a++) {
      const ang = (a / 48) * TAU;
      for (let rr = 0; rr <= m(0.5); rr += 0.8) {
        const id = rr > m(0.42) ? PAL.black : (a % 8 === 0 ? PAL.gold : 0);
        if (!id) continue;
        S.set(Math.round(-m(0.1) + Math.cos(ang) * rr), Math.round(m(0.5) + Math.sin(ang) * rr), Math.round(sz * m(0.68)), id);
      }
    }
  }
  // driver + noble
  S.box(-m(0.3), m(0.65), -m(0.25), m(0.05), m(1.75), m(0.0), PAL.purple);
  S.box(-m(0.28), m(1.75), -m(0.23), m(0.02), m(2.0), -m(0.02), PAL.skin);
  S.box(-m(0.3), m(2.0), -m(0.25), m(0.05), m(2.2), m(0.0), PAL.gold);
  S.box(-m(0.3), m(0.65), m(0.05), m(0.05), m(1.65), m(0.3), PAL.cloth);
  S.box(-m(0.28), m(1.65), m(0.07), m(0.02), m(1.9), m(0.28), PAL.skin);
  // parasol
  S.box(-m(0.2), m(1.9), m(0.15), -m(0.1), m(2.7), m(0.25), PAL.gold);
  S.box(-m(0.7), m(2.7), -m(0.35), m(0.35), m(2.8), m(0.75), PAL.saffron);
  return S.geometry([0, 0, 0]);
}

export function cart() {
  const s = 0.15; const m = (v) => v / s;
  const S = new Sculpt(s);
  // two oxen
  for (const z of [-0.45, 0.45]) {
    S.box(m(1.3), m(0.75), m(z - 0.3), m(2.9), m(1.5), m(z + 0.3), PAL.ox);
    for (const [lx, lz] of [[1.45, -0.18], [1.45, 0.18], [2.7, -0.18], [2.7, 0.18]]) S.box(m(lx) - 1, 0, m(z + lz) - 1, m(lx) + 1, m(0.8), m(z + lz) + 1, PAL.ox);
    S.box(m(2.8), m(1.1), m(z - 0.2), m(3.3), m(1.55), m(z + 0.2), PAL.ox);
    S.box(m(2.9), m(1.55), m(z - 0.35), m(3.0), m(1.75), m(z + 0.35), PAL.cloth);
  }
  S.box(m(0.5), m(1.25), -1, m(2.9), m(1.35), 1, PAL.timber);
  S.box(-m(1.3), m(0.7), -m(0.75), m(0.6), m(0.85), m(0.75), PAL.timber);
  S.box(-m(1.3), m(0.85), -m(0.75), m(0.6), m(1.15), -m(0.65), PAL.cedar);
  S.box(-m(1.3), m(0.85), m(0.65), m(0.6), m(1.15), m(0.75), PAL.cedar);
  // cargo: sacks + amphorae
  S.ell(-m(0.8), m(1.15), -m(0.3), m(0.35), m(0.3), m(0.3), PAL.cloth);
  S.ell(-m(0.8), m(1.15), m(0.3), m(0.35), m(0.3), m(0.3), PAL.cloth);
  S.ell(-m(0.2), m(1.3), 0, m(0.22), m(0.45), m(0.22), PAL.terracotta);
  S.ell(m(0.3), m(1.3), -m(0.3), m(0.2), m(0.4), m(0.2), PAL.terracotta2);
  S.ell(m(0.3), m(1.2), m(0.35), m(0.3), m(0.3), m(0.3), PAL.saffron);
  for (const sz of [-1, 1]) for (let a = 0; a < 40; a++) {
    const ang = (a / 40) * TAU;
    for (let rr = 0; rr <= m(0.55); rr += 0.8) S.set(Math.round(-m(0.4) + Math.cos(ang) * rr), Math.round(m(0.55) + Math.sin(ang) * rr), Math.round(sz * m(0.85)), rr > m(0.45) || a % 10 === 0 ? PAL.timber : 0);
  }
  // driver
  S.box(m(0.6), m(0.85), -m(0.2), m(0.95), m(1.95), m(0.15), PAL.cloth);
  S.box(m(0.62), m(1.95), -m(0.18), m(0.93), m(2.2), m(0.13), PAL.skin);
  return S.geometry([0, 0, 0]);
}

// --- relief panel: procession of tribute bearers ----------------------------
// spans 4 m along X, 2.2 m tall, relief faces +Z; origin bottom-centre of the back
export function procession(seed = 1, registers = 3) {
  const s = 0.08; const m = (v) => v / s;
  const S = new Sculpt(s); const rnd = mulberry32(seed);
  const W = m(4), Ht = m(2.2);
  S.box(-W / 2, 0, -2, W / 2, Ht, 0, PAL.limestone2);
  const regH = Ht / registers;
  const garb = [PAL.crimson, PAL.royalBlue, PAL.purple, PAL.turquoise, PAL.saffron, PAL.lapis];
  for (let r = 0; r < registers; r++) {
    const y0 = Math.round(r * regH);
    // rosette band at register base
    S.box(-W / 2, y0, 0, W / 2, y0 + 2, 1, PAL.limestone);
    for (let x = -W / 2 + 2; x < W / 2; x += 5) S.set(Math.round(x), y0 + 1, 1, r % 2 ? PAL.lapis : PAL.gold);
    const g1 = garb[Math.floor(rnd() * garb.length)], g2 = garb[Math.floor(rnd() * garb.length)];
    for (let x = -W / 2 + 4; x < W / 2 - 4; x += 8) {
      const fx = Math.round(x), fy = y0 + 2;
      const fh = Math.round(regH - 4);
      const g = (Math.floor(x / 8) & 1) ? g1 : g2;
      // robe/body
      S.box(fx, fy, 0, fx + 3, fy + Math.round(fh * 0.72), 2, g);
      S.box(fx, fy, 0, fx + 3, fy + 1, 2, PAL.limestoneDark);
      // head + cap
      S.box(fx, fy + Math.round(fh * 0.72), 0, fx + 3, fy + Math.round(fh * 0.88), 2, PAL.limestone);
      S.box(fx, fy + Math.round(fh * 0.88), 0, fx + 3, fy + fh, 2, (rnd() > 0.5 ? PAL.limestoneDark : g));
      // gift held forward
      const gift = rnd();
      if (gift < 0.4) S.box(fx + 3, fy + Math.round(fh * 0.45), 1, fx + 5, fy + Math.round(fh * 0.62), 3, PAL.gold); // vessel
      else if (gift < 0.7) { // led animal
        S.box(fx + 4, fy + 1, 0, fx + 7, fy + Math.round(fh * 0.4), 1, PAL.limestone);
        S.box(fx + 6, fy + Math.round(fh * 0.35), 0, fx + 8, fy + Math.round(fh * 0.55), 1, PAL.limestone);
      } else S.box(fx + 3, fy + Math.round(fh * 0.5), 1, fx + 4, fy + Math.round(fh * 0.9), 2, PAL.bronze); // spear/staff
    }
  }
  // cornice
  S.box(-W / 2, Ht, -2, W / 2, Ht + 2, 1, PAL.limestone);
  return S.geometry([0, 0, 0]);
}

// Faravahar / winged disc for tomb & gate facades (faces +Z)
export function wingedDisc() {
  const S = new Sculpt(0.1);
  for (let i = -24; i <= 24; i++) {
    const h = Math.max(1, Math.round(7 - Math.abs(i) * 0.22));
    for (let j = 0; j < h; j++) S.set(i, 10 - j + Math.round(Math.abs(i) * 0.12), 0, (j % 2 ? PAL.gold : PAL.goldDark)).set(i, 10 - j + Math.round(Math.abs(i) * 0.12), -1, PAL.goldDark);
  }
  for (let a = 0; a < 40; a++) { const ang = (a / 40) * TAU; for (let rr = 3; rr < 5; rr += 0.7) S.set(Math.round(Math.cos(ang) * rr), Math.round(8 + Math.sin(ang) * rr), 1, PAL.gold); }
  S.box(-2, 12, 0, 2, 20, 2, PAL.gold); // figure
  S.box(-1, 20, 0, 2, 23, 2, PAL.gold);
  S.box(-5, 1, 0, 5, 4, 1, PAL.goldDark); // tail
  return S.geometry([0, 0, 0]);
}

// Royal standard: golden falcon on a staff; flag is a separate waving mesh
export function standardPole() {
  const S = new Sculpt(0.1);
  S.box(-1, 0, -1, 1, 80, 1, PAL.cedarDark);
  S.box(-3, 80, -1, 3, 83, 1, PAL.gold);
  S.box(-1, 83, -1, 2, 88, 1, PAL.gold);
  S.box(-6, 85, 0, 6, 87, 1, PAL.gold); // wings
  return S.geometry([0, 0, 0]);
}

export function flag() {
  const S = new Sculpt(0.1);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 16; j++) {
    let id = PAL.crimson;
    if (j < 2 || j > 13) id = PAL.gold;
    else if (i > 9 && i < 16 && j > 5 && j < 10) id = PAL.gold;
    else if ((i + j) % 9 === 0) id = PAL.purple;
    S.set(i, j, 0, id);
  }
  return S.geometry([0, 0, 0]);
}

// Royal pavilion tent (crimson/blue stripes, gold finial)
export function pavilion(colA = PAL.crimson, colB = PAL.cloth, size = 1) {
  const vs = size > 1.2 ? 0.25 : 0.4;
  const S = new Sculpt(vs); const m = (v) => v / vs;
  const R = Math.round(m(4 * size)), Hw = Math.round(m(2.4 * size)), Hr = Math.round(m(2.2 * size));
  for (let j = 0; j < Hw; j++) for (let i = -R; i <= R; i++) for (let k = -R; k <= R; k++) {
    const d = Math.hypot(i, k);
    if (d > R || d < R - 1.2) continue;
    if (Math.abs(i) < R * 0.3 && k > 0 && j < Hw - 1) continue; // door opening toward +Z
    const ang = Math.atan2(k, i);
    S.set(i, j, k, Math.floor(((ang + Math.PI) / TAU) * 16) % 2 ? colA : colB);
  }
  for (let j = 0; j < Hr; j++) {
    const r = R * (1 - j / Hr) + 0.5;
    for (let i = -R - 1; i <= R + 1; i++) for (let k = -R - 1; k <= R + 1; k++) {
      const d = Math.hypot(i, k);
      if (d > r || d < r - 1.6) continue;
      const ang = Math.atan2(k, i);
      S.set(i, Hw + j, k, Math.floor(((ang + Math.PI) / TAU) * 16) % 2 ? colA : (j === 0 ? PAL.gold : colB));
    }
  }
  S.box(-1, Hw + Hr - 1, -1, 1, Hw + Hr + Math.round(m(0.8)), 1, PAL.gold);
  return S.geometry([0, 0, 0]);
}
