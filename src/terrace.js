// Zones A-C: the Great Terrace, its palaces, and the rock-cut tombs.
// Positions: Schmidt 1953 Fig. 21 (see site.js). Heights in metres above the plain.
import { PAL } from './palette.js';
import { K } from './planner.js';
import { B, STAIR, TERRACE_POLY, LV, inPoly } from './site.js';
import { hash2, hash3, mulberry32 } from './noise.js';

export function buildTerrace(b) {
  const { P, T } = b;
  const hero = (n, r, k = K.BUILDING) => P.must(n, r, k);

  // ---------------- reservations (Zone A fixed heroes first, then Zone B) --------------
  hero('Grand Stairway', STAIR.zone, K.STAIR);
  hero('Gate of All Nations', [-163.2, 167.9, -129.4, 201.7]);
  hero('Army Street south wall', [-129.4, 170.5, -22, 180.4]);
  hero('Army Street north wall', [-129.4, 190.1, -22, 196.5]);
  hero('Army Street', [-129.4, 180.4, -22, 190.1], K.PATH);
  hero('Apadana', [-186.6, 1.3, -74.6, 113.3]);
  hero('Apadana north stair', [-152, 113.3, -109, 123], K.STAIR);
  hero('Apadana east stair', [-74.6, 36, -64.6, 79], K.STAIR);
  hero('Unfinished Gate', [-7.3, 147, 26.7, 181]);
  hero('Hall of 100 Columns', [-23.5, -7, 52, 84]);
  hero('Tripylon', [-63, -31, -41, -7]);
  hero('Tripylon stair', [-57, -7, -47, 1], K.STAIR);
  hero('Tachara', [-172.5, -46, -142.5, -8]);
  hero('Tachara stair', [-165, -52, -150, -46], K.STAIR);
  hero('Palace G', [-130, -48, -100, -22]);
  hero('Hadish', [-140.8, -116.5, -80.8, -76.5]);
  hero('Hadish stair', [-125, -76.5, -96, -70], K.STAIR);
  hero('Palace H', [-183, -116, -149, -80]);
  hero('Palace D', [-79, -110, -51, -80]);
  hero('Harem', [-36, -150, 3, -40]);
  hero('Treasury', [10, -157, 86, -22]);
  hero('Stair main-south', [-74, -6, -66, 2], K.STAIR);
  hero('Stair south-low', [-52, -64, -40, -58], K.STAIR);
  hero('Stair to Treasury', [69, -18, 75, -12], K.STAIR);
  hero('Stair to Harem', [-20, -18, -12, -12], K.STAIR);

  // processional ways (paths) — stone paving painted brighter
  const paths = [
    ['Stair top to Gate', [-179.5, 181, -163.2, 189]],
    ['Gate to Apadana court', [-150.5, 123, -142, 167.9]],
    ['North court way', [-142, 136, -20, 144]],
    ['Throne forecourt way', [9.5, 84, 19, 147]],
    ['East court way', [-64.6, 53, -23.5, 61]],
    ['Unfinished forecourt', [-20, 181, 30, 199]],
    ['South court way', [-40, -11.5, 68, -7.5]],
  ];
  for (const [n, r] of paths) if (P.reserve(n, r, K.PATH)) T.paintRect(r, (x, y) => ((x + y) & 3 ? PAL.processional : PAL.paving));

  // carve stairs between terrace levels (terrain cut to the lower level)
  T.paintRect([-52, -64, -40, -58], PAL.paving, LV.low);
  T.paintRect([69, -18, 75, -12], PAL.paving, LV.low);
  T.paintRect([-20, -18, -12, -12], PAL.paving, LV.low);

  terraceParapet(b);
  grandStair(b);
  gateOfNations(b);
  armyStreet(b);
  apadana(b);
  unfinishedGate(b);
  throneHall(b);
  tripylon(b);
  southPalaces(b);
  harem(b);
  treasury(b);
  levelStairs(b);
  drains(b);
  tombs(b);
  fortifications(b);
  garrison(b);
  terraceGraph(b);
}

// ---------------------------------------------------------------- terrace edge
function terraceParapet(b) {
  const { T } = b;
  const poly = TERRACE_POLY;
  for (let e = 0; e < poly.length; e++) {
    const [xa, ya] = poly[e], [xb, yb] = poly[(e + 1) % poly.length];
    const L = Math.hypot(xb - xa, yb - ya);
    const tx = (xb - xa) / L, ty = (yb - ya) / L;
    let nx = -ty, ny = tx;
    const mx = (xa + xb) / 2, my = (ya + yb) / 2;
    if (!inPoly(mx + nx * 2, my + ny * 2)) { nx = -nx; ny = -ny; }
    for (let s = 0; s < L; s += 0.5) {
      const x = xa + tx * s + nx * 0.7, y = ya + ty * s + ny * 0.7;
      if (x > STAIR.zone[0] - 1 && x < STAIR.zone[2] + 1 && y > STAIR.zone[1] - 1 && y < STAIR.zone[3] + 1) continue;
      const lv = T.height(x, y);
      const out = T.height(xa + tx * s - nx * 2.5, ya + ty * s - ny * 2.5);
      if (out > lv - 3) continue;
      const xs = Math.floor(x * 2) / 2, ys = Math.floor(y * 2) / 2;
      b.box(xs, ys, xs + 0.5, ys + 0.5, lv, lv + 0.5, PAL.limestoneDark);
      const d = s % 2.5;
      if (d < 1.5) {
        b.box(xs, ys, xs + 0.5, ys + 0.5, lv + 0.5, lv + 1.5, PAL.limestone);
        if (d > 0.25 && d < 1.25) b.box(xs, ys, xs + 0.5, ys + 0.5, lv + 1.5, lv + 2, PAL.limestone);
      }
    }
  }
}

// ---------------------------------------------------------------- Grand Stairway
function grandStair(b) {
  const S = STAIR;
  const [lx0, lx1] = S.lowerX, [ux0, ux1] = S.upperX;
  const blocks = b.stoneBlocks(PAL.retaining, PAL.retaining2);
  // solid core under the upper flights and top landing
  b.box(ux0, S.landing[0], ux1, S.landing[1], 0, S.top, blocks);
  b.floor(ux0, S.landing[0], ux1, S.landing[1], S.top + 0.5, PAL.processional);
  // bottom landing
  b.box(lx0, S.bottom[0], lx1, S.bottom[1], 0, 0.5, PAL.limestone);
  // lower flights
  b.stairs(lx0, S.lowN[0], lx1, S.lowN[1], 0, S.mid, 'N', 0);
  b.stairs(lx0, S.lowS[0], lx1, S.lowS[1], 0, S.mid, 'S', 0);
  // landings (both rows)
  b.box(lx0, S.landN[0], ux1, S.landN[1], 0, S.mid, blocks);
  b.box(lx0, S.landS[0], ux1, S.landS[1], 0, S.mid, blocks);
  // upper flights, reversing
  b.stairs(ux0, S.landing[1], ux1, S.landN[0], S.mid, S.top + 0.5, 'S', 0);
  b.stairs(ux0, S.landS[1], ux1, S.landing[0], S.mid, S.top + 0.5, 'N', 0);
  // close the strip between the flights and the terrace edge (x -180 .. zone edge)
  // the terrain recess is cut to whole metres (paintRect), so fill up to the next metre
  b.box(ux1, STAIR.zone[1], Math.ceil(STAIR.zone[2]), STAIR.zone[3], 0, S.top, blocks);
  // outer terrace face pieces north/south of the stair block
  b.box(STAIR.zone[0], S.landN[1], Math.ceil(STAIR.zone[2]), STAIR.zone[3], 0, S.top, blocks);
  b.box(STAIR.zone[0], STAIR.zone[1], Math.ceil(STAIR.zone[2]), S.landS[0], 0, S.top, blocks);
  // parapets with merlons: outer (west) parapet along lower flights, divider on upper flights
  const parapet = (x0, x1, ya, yb, za, zb) => {
    const n = Math.round(Math.abs(yb - ya) / 0.5);
    for (let s = 0; s < n; s++) {
      const y = Math.min(ya, yb) + s * 0.5;
      const t = (ya < yb ? s : n - 1 - s) / n;
      const z = Math.floor((za + (zb - za) * t) * 2) / 2;
      b.box(x0, y, x1, y + 0.5, z - 0.5, z + 1, PAL.limestone);
      if (s % 4 < 2) b.box(x0, y, x1, y + 0.5, z + 1, z + 2, PAL.limestone);
    }
  };
  parapet(S.face - 0.5, S.face + 0.5, S.lowN[0], S.lowN[1], 0.5, S.mid + 0.5);
  parapet(S.face - 0.5, S.face + 0.5, S.lowS[1], S.lowS[0], 0.5, S.mid + 0.5);
  parapet(S.face - 0.5, S.face + 0.5, S.landN[0], S.landN[1], S.mid, S.mid);
  parapet(S.face - 0.5, S.face + 0.5, S.landS[0], S.landS[1], S.mid, S.mid);
  parapet(lx1, ux0 + 0.5, S.landing[1], S.landN[0], S.top + 0.5, S.mid);
  parapet(lx1, ux0 + 0.5, S.landS[1], S.landing[0], S.mid, S.top + 0.5);
  parapet(S.face - 0.5, ux1, S.landN[1] - 0.5, S.landN[1], S.mid, S.mid);
  parapet(S.face - 0.5, ux1, S.landS[0], S.landS[0] + 0.5, S.mid, S.mid);
  // braziers + Immortals at the foot and the top
  b.brazier(-197.5, 176.5, 0); b.brazier(-197.5, 191.5, 0);
  b.brazier(-178.5, 173, S.top); b.brazier(-178.5, 196, S.top);
  b.lights.push([-197.5, 184, 2.5], [-178, 184.5, 14.5]);
  b.guardPair(-196.5, 179, -196.5, 189, 0, Math.PI);
  b.guardPair(-182, 174.5, -182, 194.5, S.top + 0.5, Math.PI);
}

// ---------------------------------------------------------------- Gate of All Nations
function gateOfNations(b) {
  const g = B.gate; const [cx, cy] = g.c;
  const x0 = -163.2, x1 = -129.4, y0 = 167.9, y1 = 201.7, z = LV.main, fl = z + 0.5;
  const top = 30.5;
  b.box(x0, y0, x1, y1, z, top, b.plasterWall(PAL.paleGrey));
  b.clear(x0 + 4.5, y0 + 4.5, x1 - 4.5, y1 - 4.5, z, top);
  b.floor(x0 + 4.5, y0 + 4.5, x1 - 4.5, y1 - 4.5, fl, PAL.paving);
  // stone socle course
  b.ring(x0, y0, x1, y1, 0.5, z, z + 1.5, PAL.limestone);
  // doorways: west + east 7 m wide (bulls stand in the passage), south 5 m
  b.door('x', x0, x0 + 4.5, cy, 7, fl, 11.8);
  b.door('x', x1 - 4.5, x1, cy, 7, fl, 11.8);
  b.door('y', y0, y0 + 4.5, cx, 5, fl, 10);
  b.floor(x0 - 0.5, cy - 3.5, x0 + 4.5, cy + 3.5, fl, PAL.paving);
  b.floor(x1 - 4.5, cy - 3.5, x1 + 0.5, cy + 3.5, fl, PAL.paving);
  b.floor(cx - 2.5, y0 - 0.5, cx + 2.5, y0 + 4.5, fl, PAL.paving);
  // windows high on N wall
  for (const dx of [-8, 0, 8]) b.niche('y', y1, 1, cx + dx, 2.5, 21, 4);
  // guardians: west bulls facing the stair, east lamassu facing the Army Street
  b.add('gateBull', x0 + 2.4, cy - 2.65, fl, Math.PI);
  b.add('gateBull', x0 + 2.4, cy + 2.65, fl, Math.PI);
  b.add('lamassu', x1 - 2.4, cy - 2.65, fl, 0);
  b.add('lamassu', x1 - 2.4, cy + 2.65, fl, 0);
  // 4 columns (bell base, bull capitals), 16.66 m
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) b.add('colGate', cx + dx * g.colSpacing / 2, cy + dy * g.colSpacing / 2, fl, 0);
  // roof + glazed frieze + stepped merlons
  b.roof(x0 + 4.5, y0 + 4.5, x1 - 4.5, y1 - 4.5, fl + g.colH, 'cedar');
  b.box(x0, y0, x1, y1, top - 1, top, PAL.limestone2);
  b.clear(x0 + 4.5, y0 + 4.5, x1 - 4.5, y1 - 4.5, top - 1, top);
  b.friezeRect(x0, y0, x1, y1, top - 3, 0);
  b.merlonRect(x0, y0, x1, y1, top, PAL.limestone);
  // standards on the four corners
  for (const [px, py] of [[x0 + 1, y0 + 1], [x0 + 1, y1 - 1], [x1 - 1, y0 + 1], [x1 - 1, y1 - 1]]) b.banners.push([px, py, top]);
  b.brazier(x0 - 2, cy - 5.5, z); b.brazier(x0 - 2, cy + 5.5, z);
  b.brazier(x1 + 2, cy - 5.5, z); b.brazier(x1 + 2, cy + 5.5, z);
  b.lights.push([x0 - 3, cy, z + 3], [x1 + 3, cy, z + 3]);
  b.guardPair(x0 - 1.5, cy - 4.2, x0 - 1.5, cy + 4.2, fl, Math.PI);
  b.guardPair(x1 + 1.5, cy - 4.2, x1 + 1.5, cy + 4.2, fl, 0);
  b.guardPair(cx - 3.3, y0 - 1.5, cx + 3.3, y0 - 1.5, fl, -Math.PI / 2);
}

function armyStreet(b) {
  const z = LV.main, top = z + 9;
  const mb = b.plasterWall(PAL.plasterGreen);
  b.box(-129.4, 170.5, -22, 180.4, z, top, mb);
  b.box(-129.4, 190.1, -22, 196.5, z, top, mb);
  // niched street faces
  for (let x = -126; x < -24; x += 3) {
    b.clear(x, 179.9, x + 1.5, 180.4, z + 1, top - 1.5);
    b.clear(x, 190.1, x + 1.5, 190.6, z + 1, top - 1.5);
  }
  b.roof(-129.4, 170.5, -22, 180.4, top, 'mud');
  b.roof(-129.4, 190.1, -22, 196.5, top, 'mud');
  b.merlonLine(-129.4, 180.15, -22, 180.15, top, PAL.plasterGreen);
  b.merlonLine(-129.4, 190.35, -22, 190.35, top, PAL.plasterGreen);
  b.floor(-129.4, 180.4, -22, 190.1, z + 0.5, (i, j, k) => (i & 3 ? PAL.processional : PAL.paving));
  for (let x = -120; x < -25; x += 24) b.guardPair(x, 181.5, x, 189, z + 0.5, Math.PI / 2);
}

// ---------------------------------------------------------------- Apadana
function apadana(b) {
  const A = B.apadana; const [cx, cy] = A.c;
  const z = LV.main, fl = A.floor; // 14.5
  const pf = [cx - 56, cy - 56, cx + 56, cy + 56]; // platform -186.6..-74.6, 1.3..113.3
  const blocks = b.stoneBlocks(PAL.retaining, PAL.limestone2);
  b.box(pf[0], pf[1], pf[2], pf[3], z, fl - 0.5, blocks);
  b.floor(pf[0], pf[1], pf[2], pf[3], fl, PAL.paving);
  // merlon parapet along the platform edge (gaps at stairs)
  b.merlonLine(pf[0] + 0.25, pf[1], pf[0] + 0.25, pf[3], fl);
  b.merlonLine(pf[0], pf[1] + 0.25, pf[2], pf[1] + 0.25, fl);
  b.merlonLine(pf[0], pf[3] - 0.25, -152, pf[3] - 0.25, fl);
  b.merlonLine(-109, pf[3] - 0.25, pf[2], pf[3] - 0.25, fl);
  b.merlonLine(pf[2] - 0.25, pf[1], pf[2] - 0.25, 36, fl);
  b.merlonLine(pf[2] - 0.25, 79, pf[2] - 0.25, pf[3], fl);

  const hi = 35.55, po = 53.55; // hall outer half, portico outer half
  const wallTop = fl + 19.26 + 0.75;
  const plaster = b.plasterWall(PAL.paleGrey);
  // hall walls
  b.ring(cx - hi, cy - hi, cx + hi, cy + hi, A.wall, fl, wallTop, plaster);
  b.ring(cx - hi, cy - hi, cx + hi, cy + hi, 0.5, fl, fl + 1.5, PAL.limestone);
  // doors N, E, W + two windows each side
  const dw = 5, dh = 12;
  b.door('y', cy + hi - A.wall, cy + hi, cx, dw, fl, dh);
  b.door('x', cx + hi - A.wall, cx + hi, cy, dw, fl, dh);
  b.door('x', cx - hi, cx - hi + A.wall, cy, dw, fl, dh);
  b.door('y', cy - hi, cy - hi + A.wall, cx, 3.5, fl, 9);
  for (const o of [-17, 17]) {
    b.door('y', cy + hi - A.wall, cy + hi, cx + o, 3.5, fl + 3, 7);
    b.door('x', cx + hi - A.wall, cx + hi, cy + o, 3.5, fl + 3, 7);
    b.door('x', cx - hi, cx - hi + A.wall, cy + o, 3.5, fl + 3, 7);
  }
  // corner towers
  const towerTop = wallTop + 4;
  for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const tx0 = cx + sx * hi, tx1 = cx + sx * po, ty0 = cy + sy * hi, ty1 = cy + sy * po;
    const r = [Math.min(tx0, tx1), Math.min(ty0, ty1), Math.max(tx0, tx1), Math.max(ty0, ty1)];
    b.box(r[0], r[1], r[2], r[3], fl, towerTop, plaster);
    b.ring(r[0], r[1], r[2], r[3], 0.5, fl, fl + 1.5, PAL.limestone);
    b.friezeRect(r[0], r[1], r[2], r[3], towerTop - 3.5, 1);
    b.merlonRect(r[0], r[1], r[2], r[3], towerTop, PAL.limestone);
    b.box(r[0], r[1], r[2], r[3], towerTop - 0.5, towerTop, PAL.limestone2);
    // tower doors toward the portico
    b.door(sx > 0 ? 'x' : 'x', r[0], r[2], cy + sy * (hi + 9), 3, fl, 7);
    b.banners.push([cx + sx * (po - 1.5), cy + sy * (po - 1.5), towerTop]);
  }
  // south store-rooms band
  b.box(cx - hi, cy - po, cx + hi, cy - hi, fl, fl + 10, plaster);
  for (let x = cx - hi + 2; x < cx + hi - 6; x += 8) b.clear(x, cy - po + 2, x + 6, cy - hi - 1, fl, fl + 9);
  b.roof(cx - hi, cy - po, cx + hi, cy - hi, fl + 10, 'mud');
  // columns: 6x6 hall (bull), porticoes N/E (bull) W (lion)
  const off = [-21.625, -12.975, -4.325, 4.325, 12.975, 21.625];
  for (const ox of off) for (const oy of off) b.add('colApadana', cx + ox, cy + oy, fl, 0);
  for (const d of [39.85, 48.5]) for (const o of off) {
    b.add('colApadana', cx + o, cy + d, fl, 0);
    b.add('colApadana', cx + d, cy + o, fl, Math.PI / 2);
    b.add('colApadanaLion', cx - d, cy + o, fl, Math.PI / 2);
  }
  // roofs over hall and porticoes
  const rz = fl + 19.26;
  b.roof(cx - hi, cy - hi, cx + hi, cy + hi, rz, 'cedar');
  b.roof(cx - hi, cy + hi, cx + hi, cy + po, rz, 'cedar');
  b.roof(cx + hi, cy - hi, cx + po, cy + hi, rz, 'cedar');
  b.roof(cx - po, cy - hi, cx - hi, cy + hi, rz, 'cedar');
  b.friezeRect(cx - hi, cy - hi, cx + hi, cy + hi, wallTop - 3, 0);
  b.merlonRect(cx - hi, cy - hi, cx + hi, cy + hi, wallTop, PAL.limestone);

  // ---- north stairway (faces the court toward the Gate): flights rise toward the centre
  const yN0 = pf[3], yN1 = 123;
  b.stairs(-152, yN0, -138, yN1 - 0.5, z, fl, 'E', z);
  b.stairs(-123, yN0, -109, yN1 - 0.5, z, fl, 'W', z);
  b.box(-138, yN0, -123, yN1, z, fl - 0.5, blocks);
  b.floor(-138, yN0, -123, yN1, fl, PAL.paving);
  stairParapetX(b, -152, -138, yN1 - 0.5, z, fl, 1);
  stairParapetX(b, -109, -123, yN1 - 0.5, z, fl, 1);
  b.merlonLine(-138, yN1 - 0.25, -123, yN1 - 0.25, fl);
  // relief: processions along the north face, central panel with the winged disc
  for (let x = pf[0] + 4; x <= -156; x += 4) b.add('procession', x, yN0, z, Math.PI);
  for (let x = -105; x <= pf[2] - 4; x += 4) b.add('procession', x, yN0, z, Math.PI);
  for (let x = -150; x <= -140; x += 4) b.add('procession', x, yN1, z, Math.PI);
  for (let x = -121; x <= -111; x += 4) b.add('procession', x, yN1, z, Math.PI);
  for (const x of [-134.5, -126.5]) b.add('procession', x, yN1, z, Math.PI);
  b.add('wingedDisc', -130.5, yN1 + 0.1, z + 0.5, Math.PI);
  b.brazier(-155, 125, z); b.brazier(-106, 125, z);
  b.lights.push([-130.5, 126, z + 3]);
  b.guardPair(-139.5, 124.5, -121.5, 124.5, z, Math.PI / 2);

  // ---- east stairway (tribute bearers, faces the Throne Hall court)
  const xE0 = pf[2], xE1 = -64.6;
  b.stairs(xE0, 36, xE1 + 0.5, 50, z, fl, 'N', z);
  b.stairs(xE0, 64.6, xE1 + 0.5, 79, z, fl, 'S', z);
  b.box(xE0, 50, xE1, 64.6, z, fl - 0.5, blocks);
  b.floor(xE0, 50, xE1, 64.6, fl, PAL.paving);
  stairParapetY(b, 36, 50, xE1, z, fl);
  stairParapetY(b, 79, 64.6, xE1, z, fl);
  b.merlonLine(xE1 - 0.25, 50, xE1 - 0.25, 64.6, fl);
  for (let y = pf[1] + 4; y <= 32; y += 4) b.add('procession', xE0, y, z, Math.PI / 2);
  for (let y = 83; y <= pf[3] - 4; y += 4) b.add('procession', xE0, y, z, Math.PI / 2);
  for (let y = 38; y <= 48; y += 4) b.add('procession', xE1, y, z, Math.PI / 2);
  for (let y = 66.6; y <= 77; y += 4) b.add('procession', xE1, y, z, Math.PI / 2);
  for (const y of [53.3, 61.3]) b.add('procession', xE1, y, z, Math.PI / 2);
  b.add('wingedDisc', xE1 + 0.1, 57.3, z + 0.5, Math.PI / 2);
  b.brazier(-62.5, 33.5, z); b.brazier(-62.5, 81.5, z);
  b.lights.push([-62, 57.3, z + 3]);
  b.guardPair(-63, 49, -63, 65.6, z, 0);
  // braziers on the platform at the porticoes
  for (const o of [-26, 26]) { b.brazier(cx + o, cy + po + 1.5, fl); b.brazier(cx + po + 1.5, cy + o, fl); b.brazier(cx - po - 1.5, cy + o, fl); }
  b.guardPair(cx - 3.5, cy + hi + 1, cx + 3.5, cy + hi + 1, fl, Math.PI / 2);
  b.guardPair(cx + hi + 1, cy - 3.5, cx + hi + 1, cy + 3.5, fl, 0);
  b.guardPair(cx - hi - 1, cy - 3.5, cx - hi - 1, cy + 3.5, fl, Math.PI);
}

function stairParapetX(b, xa, xb, y, z0, z1) {
  const n = Math.round(Math.abs(xb - xa) / 0.5);
  for (let s = 0; s < n; s++) {
    const x = Math.min(xa, xb) + s * 0.5;
    const t = (xa < xb ? s : n - 1 - s) / n;
    const z = Math.floor((z0 + (z1 - z0) * t + 0.5) * 2) / 2;
    b.box(x, y, x + 0.5, y + 0.5, z0, z + 0.5, PAL.limestone);
    if (s % 4 < 2) b.box(x, y, x + 0.5, y + 0.5, z + 0.5, z + 1.5, PAL.limestone);
  }
}
function stairParapetY(b, ya, yb, x, z0, z1) {
  const n = Math.round(Math.abs(yb - ya) / 0.5);
  for (let s = 0; s < n; s++) {
    const y = Math.min(ya, yb) + s * 0.5;
    const t = (ya < yb ? s : n - 1 - s) / n;
    const z = Math.floor((z0 + (z1 - z0) * t + 0.5) * 2) / 2;
    b.box(x - 0.5, y, x, y + 0.5, z0, z + 0.5, PAL.limestone);
    if (s % 4 < 2) b.box(x - 0.5, y, x, y + 0.5, z + 0.5, z + 1.5, PAL.limestone);
  }
}

// ---------------------------------------------------------------- Unfinished Gate
function unfinishedGate(b) {
  const [cx, cy] = B.unfinished.c; const z = LV.main;
  const x0 = -7.3, x1 = 26.7, y0 = 147, y1 = 181;
  const rough = (i, j, k) => (hash3(i >> 1, j >> 1, k >> 1) > 0.5 ? PAL.limestone2 : PAL.limestoneDark);
  // walls partly raised, uneven tops
  for (let x = x0; x < x1; x += 2) for (const [ya, yb] of [[y0, y0 + 4], [y1 - 4, y1]]) {
    const h = 3 + Math.floor(hash2(Math.round(x), Math.round(ya), 3) * 6) * 0.5 * 2;
    if (x > cx - 3 && x < cx + 3) continue;
    b.box(x, ya, x + 2, yb, z, z + h, rough);
  }
  for (let y = y0 + 4; y < y1 - 4; y += 2) for (const [xa, xb] of [[x0, x0 + 4], [x1 - 4, x1]]) {
    const h = 2 + Math.floor(hash2(Math.round(y), Math.round(xa), 5) * 6) * 0.5 * 2;
    b.box(xa, y, xb, y + 2, z, z + h, rough);
  }
  b.floor(x0 + 4, y0 + 4, x1 - 4, y1 - 4, z + 0.5, PAL.paving2);
  // rough column drums + one finished column
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    const px = cx + dx * 4.7, py = cy + dy * 4.7;
    if (dx > 0 && dy > 0) { b.add('colGate', px, py, z + 0.5, 0); continue; }
    const h = 3 + hash2(dx + 3, dy + 3, 1) * 5;
    b.box(px - 1, py - 1, px + 1, py + 1, z + 0.5, z + 0.5 + h, rough);
  }
  // scaffolding (timber frame) on the west wall
  for (let x = x0 + 1; x < cx - 3; x += 3) {
    b.box(x, y0 - 1, x + 0.5, y0 - 0.5, z, z + 10, PAL.timber);
    b.box(x, y1 + 0.5, x + 0.5, y1 + 1, z, z + 10, PAL.timber);
  }
  for (const zz of [z + 4, z + 8]) {
    b.box(x0 + 1, y0 - 1.5, cx - 3, y0 - 0.5, zz, zz + 0.5, PAL.cedarLight);
    b.box(x0 + 1, y1 + 0.5, cx - 3, y1 + 1.5, zz, zz + 0.5, PAL.cedarLight);
  }
  // stacked blocks in the forecourt
  for (let q = 0; q < 10; q++) {
    const x = 28 + (q % 5) * 2.5, y = 152 + Math.floor(q / 5) * 3;
    b.box(x, y, x + 2, y + 1.5, z, z + 1 + (q % 3) * 0.5, rough);
  }
}

// ---------------------------------------------------------------- Throne Hall
function throneHall(b) {
  const Th = B.throne; const [cx, cy] = Th.c;
  const z = LV.main, fl = z + 0.5;
  const x0 = -23.45, x1 = 52.05, y0 = -6.95, y1 = 68.55, t = Th.wall;
  const rz = fl + Th.colH, top = rz + 1;
  const plaster = b.plasterWall(PAL.paleGrey);
  b.ring(x0, y0, x1, y1, t, z, top, plaster);
  b.ring(x0, y0, x1, y1, 0.5, z, z + 1.5, PAL.limestone);
  b.floor(x0 + t, y0 + t, x1 - t, y1 - t, fl, PAL.floorRed);
  // two doors on every side, 9 niches/windows between
  for (const o of [-17, 17]) {
    b.door('y', y1 - t, y1, cx + o, 4.5, fl, 9.5);
    b.door('y', y0, y0 + t, cx + o, 4, fl, 9);
    b.door('x', x0, x0 + t, cy + o, 4, fl, 9);
    b.door('x', x1 - t, x1, cy + o, 4, fl, 9);
  }
  for (const o of [-29, -8, 0, 8, 29]) {
    b.niche('y', y1, 1, cx + o, 2.2, fl + 2.5, 5, true);
    if (o) { b.niche('y', y0, -1, cx + o, 2.2, fl + 2.5, 5); b.niche('x', x0, -1, cy + o, 2.2, fl + 2.5, 5); b.niche('x', x1, 1, cy + o, 2.2, fl + 2.5, 5); }
  }
  // 10 x 10 columns
  for (let a = 0; a < 10; a++) for (let c = 0; c < 10; c++) b.add('colThrone', cx + (a - 4.5) * Th.spacing, cy + (c - 4.5) * Th.spacing, fl, 0);
  b.roof(x0, y0, x1, y1, rz, 'cedar');
  b.friezeRect(x0, y0, x1, y1, top - 2.5, 1);
  b.merlonRect(x0, y0, x1, y1, top, PAL.limestone);
  // north portico: antae + 2 x 8 columns, colossal bulls on the antae
  const py0 = y1, py1 = 84;
  b.box(x0, py0, x0 + 5.5, py1, z, top, plaster);
  b.box(x1 - 5.5, py0, x1, py1, z, top, plaster);
  b.floor(x0 + 5.5, py0, x1 - 5.5, py1, fl, PAL.paving);
  for (let i = 0; i < 8; i++) {
    const x = x0 + 9 + i * ((x1 - x0 - 18) / 7);
    b.add('colThronePortico', x, py0 + 4.5, fl, 0);
    b.add('colThronePortico', x, py0 + 11, fl, 0);
  }
  b.roof(x0, py0, x1, py1, rz, 'cedar');
  b.add('gateBull', x0 + 2.75, py1 + 1.5, fl, Math.PI / 2);
  b.add('gateBull', x1 - 2.75, py1 + 1.5, fl, Math.PI / 2);
  b.box(x0, py1, x0 + 5.5, py1 + 4.5, z, fl, PAL.limestoneDark);
  b.box(x1 - 5.5, py1, x1, py1 + 4.5, z, fl, PAL.limestoneDark);
  b.merlonLine(x0, py1 - 0.25, x1, py1 - 0.25, top, PAL.limestone);
  for (const x of [cx - 10, cx + 10]) b.brazier(x, py1 + 3, z);
  b.lights.push([cx, py1 + 4, z + 3]);
  b.guardPair(cx - 4, py1 + 1.5, cx + 4, py1 + 1.5, z, Math.PI / 2);
  b.guardPair(cx - 17 - 3, y0 - 1.5, cx - 17 + 3, y0 - 1.5, z, -Math.PI / 2);
}

// ---------------------------------------------------------------- generic palace
// rect, ground z, floor z, portico side, column grid, model, column height
function palace(b, o) {
  const [x0, y0, x1, y1] = o.rect;
  const z = o.ground, fl = o.floor, t = o.wall ?? 2;
  const colH = o.colH ?? 8;
  const rz = fl + colH, top = rz + 1;
  const pd = o.porticoDepth ?? 9;
  const blocks = b.stoneBlocks(PAL.limestone, PAL.limestoneDark);
  // podium
  if (fl - z > 0.5) b.box(x0, y0, x1, y1, z, fl - 0.5, blocks);
  b.floor(x0, y0, x1, y1, fl, o.floorId ?? PAL.paving);
  // portico strip on one side
  let hall = [x0, y0, x1, y1], por;
  if (o.portico === 'S') { hall = [x0, y0 + pd, x1, y1]; por = [x0, y0, x1, y0 + pd]; }
  else if (o.portico === 'N') { hall = [x0, y0, x1, y1 - pd]; por = [x0, y1 - pd, x1, y1]; }
  const wallId = o.dark ? b.stoneBlocks(PAL.basalt, PAL.basalt2) : b.plasterWall(o.wallId ?? PAL.paleGrey);
  b.ring(hall[0], hall[1], hall[2], hall[3], t, fl, top, wallId);
  b.ring(hall[0], hall[1], hall[2], hall[3], 0.5, fl, fl + 1, PAL.limestone);
  // inner room partitions: side rooms along the long sides
  if (o.sideRooms) {
    const sw = o.sideRooms;
    b.box(hall[0] + t, hall[1] + t, hall[0] + t + 0.5, hall[3] - t, fl, top, wallId);
    b.box(hall[0] + t + sw, hall[1] + t, hall[0] + t + sw + 1, hall[3] - t, fl, top, wallId);
    b.box(hall[2] - t - sw - 1, hall[1] + t, hall[2] - t - sw, hall[3] - t, fl, top, wallId);
    for (const x of [hall[0] + t + sw, hall[2] - t - sw - 1]) b.clear(x, (hall[1] + hall[3]) / 2 - 1.25, x + 1, (hall[1] + hall[3]) / 2 + 1.25, fl, fl + 4.5);
  }
  // doors and windows (dark polished frames)
  const hcx = (hall[0] + hall[2]) / 2, hcy = (hall[1] + hall[3]) / 2;
  if (o.portico === 'S') b.door('y', hall[1], hall[1] + t, hcx, 3.5, fl, 6.5);
  if (o.portico === 'N') b.door('y', hall[3] - t, hall[3], hcx, 3.5, fl, 6.5);
  if (o.portico !== 'S') b.door('y', hall[1], hall[1] + t, hcx, 3, fl, 5.5);
  if (o.portico !== 'N') b.door('y', hall[3] - t, hall[3], hcx, 3, fl, 5.5);
  for (let x = hall[0] + 4; x < hall[2] - 3; x += 4) {
    if (Math.abs(x - hcx) < 3) continue;
    b.niche('y', hall[1], -1, x, 1.5, fl + 2, 3, o.portico === 'S');
    b.niche('y', hall[3], 1, x, 1.5, fl + 2, 3, o.portico === 'N');
  }
  for (let y = hall[1] + 4; y < hall[3] - 3; y += 4) {
    b.niche('x', hall[0], -1, y, 1.5, fl + 2, 3, true);
    b.niche('x', hall[2], 1, y, 1.5, fl + 2, 3, true);
  }
  // hall columns
  const [nx, ny] = o.grid;
  const inX0 = hall[0] + t + (o.sideRooms ? o.sideRooms + 1 : 0), inX1 = hall[2] - t - (o.sideRooms ? o.sideRooms + 1 : 0);
  const sx = (inX1 - inX0) / nx, sy = (hall[3] - hall[1] - 2 * t) / ny;
  const sc = o.model === 'colPalace' ? colH / 8.5 : 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) b.add(o.model, inX0 + sx * (i + 0.5), hall[1] + t + sy * (j + 0.5), fl, 0, sc);
  // portico columns
  if (por) {
    const n = o.porticoCols ?? (nx % 2 ? nx + 1 : nx);
    const rows = o.porticoRows ?? 2;
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
      const x = por[0] + 3 + (i + 0.5) * ((por[2] - por[0] - 6) / n);
      const y = o.portico === 'S' ? por[3] - 2.5 - r * 4 : por[1] + 2.5 + r * 4;
      b.add(o.model, x, y, fl, 0, sc);
    }
    b.box(por[0], por[1], por[0] + t, por[3], fl, top, wallId);
    b.box(por[2] - t, por[1], por[2], por[3], fl, top, wallId);
    b.roof(por[0], por[1], por[2], por[3], rz, 'cedar');
  }
  b.roof(hall[0], hall[1], hall[2], hall[3], rz, 'cedar');
  b.friezeRect(x0, y0, x1, y1, top - 2, o.frieze ?? 0);
  b.merlonRect(x0, y0, x1, y1, top, o.dark ? PAL.basalt2 : PAL.limestone);
  if (o.banner) b.banners.push([(x0 + x1) / 2, (y0 + y1) / 2, top + 1.5]);
  return { hall, por, fl, top };
}

function tripylon(b) {
  const r = palace(b, { rect: [-63, -31, -41, -7], ground: LV.south, floor: 16.5, portico: 'N', porticoDepth: 5, porticoCols: 2, porticoRows: 1, grid: [2, 2], model: 'colPalace', colH: 8, wall: 2.5, frieze: 1, banner: true });
  b.stairs(-57, -7, -47, 1, LV.main, 16.5, 'S', LV.main);
  stairParapetY(b, 1, -7, -57 + 0.5, LV.main, 16.5);
  stairParapetY(b, 1, -7, -47, LV.main, 16.5);
  b.door('x', -63, -60.5, -20, 3, 16.5, 5.5);
  b.door('x', -43.5, -41, -20, 3, 16.5, 5.5);
  b.add('procession', -59, -7, LV.main, Math.PI);
  b.add('procession', -45, -7, LV.main, Math.PI);
  b.brazier(-58.5, 2.5, LV.main); b.brazier(-45.5, 2.5, LV.main);
  b.guardPair(-55, 2.5, -49, 2.5, LV.main, Math.PI / 2);
  b.lights.push([-52, 3, LV.main + 3]);
}

function southPalaces(b) {
  // Tachara (Palace of Darius): dark polished stone, south portico
  palace(b, { rect: [-172.5, -46, -142.5, -8], ground: LV.south, floor: B.tachara.floor, portico: 'S', porticoDepth: 9, porticoCols: 4, grid: [4, 3], model: 'colPalace', colH: 8.5, wall: 2, sideRooms: 4.5, floorId: PAL.floorRed, banner: true });
  b.stairs(-165, -52, -150, -46, LV.south, 18, 'N', LV.south);
  stairParapetY(b, -52, -46, -165 + 0.5, LV.south, 18);
  stairParapetY(b, -52, -46, -150, LV.south, 18);
  for (const x of [-170.5, -167, -148, -144.5]) b.add('procession', x, -46, LV.south, 0);
  b.brazier(-167, -53.5, LV.south); b.brazier(-148, -53.5, LV.south);
  b.guardPair(-160, -54, -155, -54, LV.south, -Math.PI / 2);
  b.lights.push([-157.5, -55, LV.south + 3]);
  // Palace G (later palace)
  palace(b, { rect: [-130, -48, -100, -22], ground: LV.south, floor: 16.5, portico: 'N', porticoDepth: 7, grid: [4, 3], model: 'colPalace', colH: 7.5, wall: 2, frieze: 1 });
  b.stairs(-118, -22, -112, -19, LV.south, 16.5, 'S', LV.south);
  // Hadish (Palace of Xerxes): 6x6 hall, north portico, raised podium + north stairs
  palace(b, { rect: [-140.8, -116.5, -80.8, -76.5], ground: LV.south, floor: B.hadish.floor, portico: 'N', porticoDepth: 9, porticoCols: 6, grid: [6, 6], model: 'colPalace', colH: 9, wall: 2.5, sideRooms: 6, banner: true });
  b.stairs(-125, -76.5, -114, -70, LV.south, 18, 'S', LV.south);
  b.stairs(-107, -76.5, -96, -70, LV.south, 18, 'S', LV.south);
  b.box(-114, -76.5, -107, -70, LV.south, 18 - 0.5, b.stoneBlocks());
  b.floor(-114, -76.5, -107, -70, 18, PAL.paving);
  for (const x of [-112.5, -108.5]) b.add('procession', x + 2, -70, LV.south, Math.PI);
  b.brazier(-127, -68.5, LV.south); b.brazier(-94, -68.5, LV.south);
  b.guardPair(-112, -69, -109, -69, LV.south, Math.PI / 2);
  b.lights.push([-110.5, -68, LV.south + 3]);
  // Palace H and Palace D
  palace(b, { rect: [-183, -116, -149, -80], ground: LV.south, floor: 16.5, portico: 'N', porticoDepth: 8, grid: [4, 4], model: 'colPalace', colH: 7.5, wall: 2, sideRooms: 4 });
  palace(b, { rect: [-79, -110, -51, -80], ground: LV.south, floor: 16, portico: 'N', porticoDepth: 7, grid: [4, 3], model: 'colPalace', colH: 7, wall: 2, frieze: 1 });
}

// ---------------------------------------------------------------- Harem of Xerxes
function harem(b) {
  const z = LV.low, fl = z + 0.5;
  const mud = b.plasterWall(PAL.plasterGreen);
  const [x0, x1] = B.harem.x, [y0, y1] = B.harem.y;
  // main wing: portico + 12-column hall at the north
  palace(b, { rect: [x0 + 2, y1 - 30, x1 - 2, y1], ground: z, floor: fl + 0.5, portico: 'N', porticoDepth: 8, porticoCols: 4, grid: [4, 3], model: 'colHarem', colH: 6.2, wall: 1.8, sideRooms: 4 });
  // apartments: rows of 4-column units with side rooms, flat mud roofs, narrow lanes
  const unitW = 12, unitD = 17;
  for (let row = 0; row < 4; row++) {
    const uy0 = y0 + 2 + row * (unitD + 3);
    if (uy0 + unitD > y1 - 33) break;
    for (let col = 0; col < 3; col++) {
      const ux0 = x0 + 1 + col * (unitW + 1);
      const ux1 = ux0 + unitW, uy1 = uy0 + unitD;
      b.ring(ux0, uy0, ux1, uy1, 1.5, z, z + 7, mud);
      b.box(ux0, uy0 + 11, ux1, uy0 + 12, z, z + 7, mud);
      b.clear(ux0 + 5, uy0 + 11, ux0 + 7, uy0 + 12, fl, fl + 3);
      b.floor(ux0 + 1.5, uy0 + 1.5, ux1 - 1.5, uy1 - 1.5, fl, PAL.floorRed);
      for (const dx of [4.5, 7.5]) for (const dy of [4, 8]) b.add('colHarem', ux0 + dx, uy0 + dy, fl, 0);
      b.door('y', uy1 - 1.5, uy1, (ux0 + ux1) / 2, 2, fl, 3.5);
      b.roof(ux0, uy0, ux1, uy1, z + 7, 'mud');
      b.merlonLine(ux0, uy1 - 0.25, ux1, uy1 - 0.25, z + 7, PAL.plasterGreen);
    }
  }
  // courtyard garden in front of the main wing
  b.brazier(x0 + 10, y1 + 3, z); b.brazier(x1 - 10, y1 + 3, z);
}

// ---------------------------------------------------------------- Treasury (maze)
function treasury(b) {
  const z = LV.low, fl = z + 0.5;
  const [x0, x1] = B.treasury.x, [y0, y1] = B.treasury.y;
  const mud = b.plasterWall(PAL.plasterGreen);
  const rnd = mulberry32(4242);
  const H = 11;
  b.ring(x0, y0, x1, y1, 2.5, z, z + H, mud);
  b.floor(x0 + 2.5, y0 + 2.5, x1 - 2.5, y1 - 2.5, fl, PAL.floorRed);
  // two great hypostyle halls (Hall 41: 99 columns, Hall 38: 100 columns, scaled grids)
  const halls = [[x0 + 4, y1 - 46, x0 + 42, y1 - 6, 9, 11], [x1 - 42, y0 + 4, x1 - 4, y0 + 44, 10, 10]];
  const rooms = [];
  for (const [a0, b0, a1, b1, nx, ny] of halls) {
    b.ring(a0, b0, a1, b1, 1.5, z, z + H, mud);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) b.add('colTreasury', a0 + 1.5 + (i + 0.5) * (a1 - a0 - 3) / nx, b0 + 1.5 + (j + 0.5) * (b1 - b0 - 3) / ny, fl, 0);
    b.roof(a0, b0, a1, b1, z + H - 1, 'cedar');
    b.door('y', b1 - 1.5, b1, (a0 + a1) / 2, 3, fl, 5);
    b.door('y', b0, b0 + 1.5, (a0 + a1) / 2, 3, fl, 5);
    rooms.push([a0, b0, a1, b1]);
  }
  // BSP the remainder into store-rooms, corridors and open courts
  const free = (r) => !rooms.some((q) => r[0] < q[2] && q[0] < r[2] && r[1] < q[3] && q[1] < r[3]);
  const split = (r, depth) => {
    const w = r[2] - r[0], h = r[3] - r[1];
    if (!free(r)) {
      if (w < 10 && h < 10) return;
    } else if ((w < 16 && h < 16) || depth > 5) {
      if (w < 5 || h < 5) return;
      const court = rnd() < 0.25 && w > 9 && h > 9;
      b.ring(r[0], r[1], r[2], r[3], 1.5, z, z + H - 2, mud);
      const side = rnd() < 0.5;
      if (side) b.door('y', r[1], r[1] + 1.5, (r[0] + r[2]) / 2, 2, fl, 3.5);
      else b.door('x', r[0], r[0] + 1.5, (r[1] + r[3]) / 2, 2, fl, 3.5);
      if (!court) {
        b.roof(r[0], r[1], r[2], r[3], z + H - 2, 'mud');
        const n = Math.floor((r[2] - r[0] - 3) / 3.5), m = Math.floor((r[3] - r[1] - 3) / 3.5);
        if (n >= 1 && m >= 1 && rnd() < 0.6) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.add('colTreasury', r[0] + 1.5 + (i + 0.5) * (r[2] - r[0] - 3) / n, r[1] + 1.5 + (j + 0.5) * (r[3] - r[1] - 3) / m, fl, 0, 0.895);
      } else {
        // open court with a portico on one side
        for (let x = r[0] + 3; x < r[2] - 2; x += 3) b.add('colTreasury', x, r[3] - 3.5, fl, 0, 0.79);
        b.roof(r[0], r[3] - 5, r[2], r[3], z + H - 3, 'mud');
      }
      return;
    }
    const vertical = w > h ? true : w < h ? false : rnd() < 0.5;
    const t = 0.35 + rnd() * 0.3;
    if (vertical) {
      const sx = Math.round((r[0] + w * t) * 2) / 2;
      split([r[0], r[1], sx, r[3]], depth + 1); split([sx + 2, r[1], r[2], r[3]], depth + 1);
    } else {
      const sy = Math.round((r[1] + h * t) * 2) / 2;
      split([r[0], r[1], r[2], sy], depth + 1); split([r[0], sy + 2, r[2], r[3]], depth + 1);
    }
  };
  split([x0 + 2.5, y0 + 2.5, x1 - 2.5, y1 - 2.5], 0);
  b.clear(68.5, y1 - 11, 75.5, y1 - 2.5, fl, z + H - 1);
  b.clear(68.5, y1 - 11, 75.5, y1 - 2.5, z + H - 2, z + H, b.R);
  b.floor(68.5, y1 - 11, 75.5, y1 - 2.5, fl, PAL.paving);
  b.merlonRect(x0, y0, x1, y1, z + H, PAL.plasterGreen);
  // single entrance (north-east), guarded
  b.door('y', y1 - 2.5, y1, 72, 3, fl, 5);
  b.guardPair(70, y1 + 1.2, 74, y1 + 1.2, z, Math.PI / 2);
  b.brazier(68, y1 + 2, z); b.brazier(76, y1 + 2, z);
}

// ---------------------------------------------------------------- level stairs + drains
function levelStairs(b) {
  b.stairs(-74, -6, -66, 2, LV.main, LV.south, 'S', LV.main);
  stairParapetY(b, 2, -6, -73.5, LV.main, LV.south);
  stairParapetY(b, 2, -6, -66, LV.main, LV.south);
  b.stairs(-52, -64, -40, -58, LV.low, LV.south, 'W', LV.low);
  b.stairs(69, -18, 75, -12, LV.low, LV.main, 'N', LV.low);
  b.stairs(-20, -18, -12, -12, LV.low, LV.main, 'N', LV.low);
}

function drains(b) {
  const { T } = b;
  // covered stone drains: inspection slabs in lines across the courts, outfalls in the west wall
  const lines = [[-178, 150, -40, 150], [-186, 125, -186, 0], [-23, 100, 60, 100], [-40, -12, 90, -12]];
  for (const [xa, ya, xb, yb] of lines) {
    const L = Math.hypot(xb - xa, yb - ya);
    for (let s = 0; s < L; s += 1) {
      const x = xa + ((xb - xa) * s) / L, y = ya + ((yb - ya) * s) / L;
      if (b.P.kindAt(x, y) === K.BUILDING || b.P.kindAt(x, y) === K.STAIR) continue;
      T.paintRect([x, y, x + 1, y + 1], s % 6 === 0 ? PAL.drainDark : PAL.pavingJoint);
    }
  }
  for (const y of [150, 60, -30]) {
    const x = y > 120 ? -195.5 : -203.5;
    b.box(x - 0.5, y, x, y + 1, 5.5, 6.5, PAL.drainDark);
    b.box(x - 0.5, y, x, y + 1, 1, 5.5, PAL.limestoneDark);
  }
}

// ---------------------------------------------------------------- Zone C: rock-cut tombs
function tombs(b) {
  b.terrainCarves = b.terrainCarves ?? [];
  for (const [tb, name] of [[B.tombN, 'Tomb of Artaxerxes II'], [B.tombS, 'Tomb of Artaxerxes III']]) {
    const L = b.T.tombLedge[`${tb.x},${tb.y}`];
    b.P.reserve(name, [tb.x - 14, tb.y - 18, tb.x + 4, tb.y + 18], K.CLIFF);
    const fx = tb.x, fy = tb.y; // cliff face at x = fx, the facade faces west
    const strata = [PAL.cliff, PAL.cliff2, PAL.cliff3, PAL.cliff, PAL.cliffShadow, PAL.cliff2];
    const rock = (i, j, k) => strata[((Math.floor(j * 0.5 / 3) % 6) + 6) % 6];
    const dressed = (i, j, k) => (hash3(i >> 2, j >> 1, k >> 2) > 0.8 ? PAL.limestoneDark : PAL.limestone2);
    const z0 = L + 2, D = 2, back = fx + D;
    // replace the 1 m cliff here by a 0.5 m shell, then cut the cruciform recess into it
    b.terrainCarves.push([fx, fy - 10.5, fx + 3, fy + 10.5, z0 - 0.5, z0 + 25]);
    b.box(fx, fy - 10.5, fx + 3, fy + 10.5, z0 - 0.5, z0 + 25, rock);
    const arms = [[5.5, z0, z0 + 7], [9.5, z0 + 7, z0 + 15], [5.5, z0 + 15, z0 + 24]];
    for (const [w, za, zb] of arms) b.clear(fx, fy - w, back, fy + w, za, zb);
    // dressed back wall of the recess
    for (const [w, za, zb] of arms) b.box(back - 0.5, fy - w, back, fy + w, za, zb, dressed);
    // portico: four engaged columns with bull capitals carrying the entablature
    for (const dy of [-6.5, -2.5, 2.5, 6.5]) {
      b.box(back - 1, fy + dy - 0.5, back - 0.5, fy + dy + 0.5, z0 + 7, z0 + 12.5, PAL.limestone);
      b.box(back - 1, fy + dy - 0.75, back - 0.5, fy + dy + 0.75, z0 + 7, z0 + 7.5, PAL.limestoneDark);
      b.box(back - 1.5, fy + dy - 1.25, back - 0.5, fy + dy + 1.25, z0 + 12.5, z0 + 13.5, PAL.limestone);
    }
    b.box(back - 1.5, fy - 9.5, back - 0.5, fy + 9.5, z0 + 13.5, z0 + 14.5, PAL.limestone);
    b.box(back - 2, fy - 9.5, back - 0.5, fy + 9.5, z0 + 14.5, z0 + 15, PAL.limestoneDark); // cavetto cornice
    // doorway into the burial chamber
    b.clear(back - 0.5, fy - 1.25, back + 1, fy + 1.25, z0 + 7, z0 + 11);
    b.box(back + 1, fy - 1.25, back + 1.5, fy + 1.25, z0 + 7, z0 + 11, PAL.basaltPolish);
    b.box(back - 1, fy - 1.75, back - 0.5, fy - 1.25, z0 + 7, z0 + 11.5, PAL.limestoneDark);
    b.box(back - 1, fy + 1.25, back - 0.5, fy + 1.75, z0 + 7, z0 + 11.5, PAL.limestoneDark);
    b.box(back - 1, fy - 1.75, back - 0.5, fy + 1.75, z0 + 11, z0 + 11.5, PAL.limestoneDark);
    // upper register: throne platform carried by the nations, the king before a fire altar, winged disc
    b.add('procession', back - 0.5, fy - 2.2, z0 + 15.5, -Math.PI / 2);
    b.add('procession', back - 0.5, fy + 2.2, z0 + 15.5, -Math.PI / 2);
    b.box(back - 1, fy - 5, back - 0.5, fy + 5, z0 + 18, z0 + 18.5, PAL.limestone);
    b.box(back - 1, fy + 0.5, back - 0.5, fy + 1.5, z0 + 18.5, z0 + 21, PAL.limestone); // king with bow
    b.box(back - 1, fy + 1.5, back - 0.5, fy + 2, z0 + 19.5, z0 + 20.5, PAL.limestoneDark);
    b.box(back - 1, fy - 2.5, back - 0.5, fy - 1.5, z0 + 18.5, z0 + 19.5, PAL.limestone); // altar
    b.braziers.push([back - 0.8, fy - 2, z0 + 19.6]);
    b.add('wingedDisc', back - 0.55, fy, z0 + 21.2, -Math.PI / 2);
    // ledge in front
    b.box(fx - 13, fy - 10, fx, fy + 10, L, L + 0.5, PAL.scree);
    b.brazier(fx - 3, fy - 7, L + 0.5); b.brazier(fx - 3, fy + 7, L + 0.5);
  }
}

// ---------------------------------------------------------------- fortification + garrison
// Mud-brick curtain wall with towers along the north and east edges (S53 p.206-211),
// barracks of the garrison behind it.
function fortifications(b) {
  const { P, T } = b;
  const mud = (i, j, k) => (hash3(i >> 2, j >> 1, k >> 2) > 0.75 ? PAL.mudbrick2 : PAL.mudbrick);
  const runs = [[[-138, 297], [-75, 292], [-72, 262], [-20, 250], [95, 230], [120, 222], [135, 140], [120, 60], [100, -110], [110, -160]]];
  for (const pts of runs) {
    let along = 0;
    for (let e = 0; e + 1 < pts.length; e++) {
      const [xa, ya] = pts[e], [xb, yb] = pts[e + 1];
      const L = Math.hypot(xb - xa, yb - ya), tx = (xb - xa) / L, ty = (yb - ya) / L;
      let nx = -ty, ny = tx;
      if (!inPoly((xa + xb) / 2 + nx * 3, (ya + yb) / 2 + ny * 3)) { nx = -nx; ny = -ny; }
      for (let s = 0; s < L; s += 0.5, along += 0.5) {
        const tower = along % 32 < 7;
        const depth = tower ? 8 : 4;
        for (let d = 1.5; d < 1.5 + depth; d += 0.5) {
          const x = xa + tx * s + nx * d, y = ya + ty * s + ny * d;
          if (!inPoly(x, y) || P.kindAt(x, y) !== K.FREE && P.kindAt(x, y) !== K.BUILDING) continue;
          const own = P.ownerAt(x, y);
          if (own && own.name !== 'Fortification') continue;
          const lv = T.height(x, y);
          const top = lv + (tower ? 12 : 9);
          const xs = Math.floor(x * 2) / 2, ys = Math.floor(y * 2) / 2;
          b.box(xs, ys, xs + 0.5, ys + 0.5, lv, top, mud);
          // merlons on the outer half of the wall walk
          if (d < 2.5 && (along % 2) < 1.2) b.box(xs, ys, xs + 0.5, ys + 0.5, top, top + 1.5, PAL.mudbrick2);
          if (!own) P.reserve('Fortification', [Math.floor(x), Math.floor(y), Math.floor(x) + 1, Math.floor(y) + 1]);
        }
      }
    }
  }
}

function garrison(b) {
  const { P, T } = b;
  const mud = b.plasterWall(PAL.plasterGreen);
  const zones = [[50, 88, 118, 222], [-128, 200, -26, 262]];
  let n = 0;
  for (const [zx0, zy0, zx1, zy1] of zones) {
    for (let y = zy0; y + 12 <= zy1; y += 21) for (let x = zx0; x + 18 <= zx1; x += 26) {
      if (hash2(x, y, 17) < 0.3) continue; // open drill yards between the blocks
      const w = 13.5 + Math.floor(hash2(x, y, 18) * 2) * 4.5;
      const r = [x, y, x + w, y + 12];
      const corners = [[r[0] - 3, r[1] - 3], [r[2] + 3, r[1] - 3], [r[0] - 3, r[3] + 3], [r[2] + 3, r[3] + 3]];
      if (!corners.every(([cx, cy]) => inPoly(cx, cy) && T.height(cx, cy) === LV.main)) continue;
      if (!P.free([r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3])) continue;
      P.reserve('Garrison barracks', r);
      const z = LV.main, h = 5 + Math.floor(hash2(x, y, 19) * 3);
      b.ring(r[0], r[1], r[2], r[3], 1, z, z + h, mud);
      for (let px = r[0] + 4.5; px < r[2] - 1; px += 4.5) b.box(px, r[1] + 1, px + 0.5, r[3] - 1, z, z + h, mud);
      for (let px = r[0] + 1; px < r[2] - 1; px += 4.5) b.door('y', r[1], r[1] + 1, px + 1.75, 1.5, z, 2.5, { frame: PAL.timber, lip: 0 });
      b.roof(r[0], r[1], r[2], r[3], z + h, 'mud');
      b.merlonLine(r[0], r[1] + 0.25, r[2], r[1] + 0.25, z + h, PAL.plasterGreen);
      if (n % 2 === 0) b.guardPair(r[0] + 2.75, r[1] - 1.2, r[0] + 7.25, r[1] - 1.2, z, -Math.PI / 2);
      n++;
    }
  }
  b.barracks = n;
}

// ---------------------------------------------------------------- waypoint graph (terrace)
function terraceGraph(b) {
  const n = (x, y, k = 'path', r = 2) => b.node(x, y, k, r);
  const L = (...a) => b.link(...a);
  const S = STAIR;
  // Grand Stairway
  const sb = n(-191, 184, 'path', 2.5);
  const lN = n(-191, 216.8, 'path', 1.5), uN = n(-183.7, 216.8, 'path', 1.5), tN = n(-183.7, 194), top = n(-183.7, 184, 'path', 2.5);
  const lS = n(-191, 151.2, 'path', 1.5), uS = n(-183.7, 151.2, 'path', 1.5), tS = n(-183.7, 174);
  L(sb, lN, uN, tN, top); L(sb, lS, uS, tS, top);
  b.stairNodes = { sb, top, lN, uN, tN };
  // Gate of All Nations
  const gW = n(-168, 184.8, 'path', 1.5), gC = n(-146.3, 184.8, 'court', 7), gE = n(-125, 185.2, 'path', 2), gS = n(-146.3, 163, 'path', 2);
  L(top, gW, gC, gE); L(gC, gS);
  b.gateNode = gC;
  // Army street -> Unfinished gate forecourt -> Throne Hall court
  const as1 = n(-90, 185.2, 'path', 3), as2 = n(-35, 185.2, 'path', 3), uf = n(9.7, 190, 'plaza', 8);
  L(gE, as1, as2, uf);
  const ufS = n(9.7, 143, 'path', 2), tc = n(14.3, 118, 'court', 12), tp = n(14.3, 88, 'path', 3), th = n(14.3, 30.8, 'court', 22);
  const uIn = n(9.7, 164, 'court', 5);
  L(uf, uIn, ufS, tc, tp, th);
  // North court between Gate and Apadana
  const ac = n(-146, 140, 'court', 9), nc = n(-80, 140, 'court', 10), nc2 = n(-20, 130, 'path', 3);
  L(gS, ac, nc, nc2, tc);
  // Apadana north stair
  const aNwb = n(-153.5, 118, 'path', 1.5), aNwt = n(-139, 118, 'path', 1.5), aNc = n(-130.6, 117, 'path', 2);
  const aNet = n(-122, 118, 'path', 1.5), aNeb = n(-107.5, 118, 'path', 1.5);
  L(ac, aNwb, aNwt, aNc, aNet, aNeb, nc);
  const apN = n(-130.6, 101, 'court', 6), apH = n(-130.6, 57.3, 'court', 18), apW = n(-174, 57.3, 'court', 5), apE = n(-86, 57.3, 'court', 5);
  L(aNc, apN, apH); L(apW, apH, apE);
  b.apadanaNode = apH;
  // Apadana east stair + east court
  const aEsb = n(-69.5, 34.5, 'path', 1.5), aEst = n(-69.5, 49.5, 'path', 1.5), aEc = n(-70, 57.3, 'path', 2);
  const aEnt = n(-69.5, 65.2, 'path', 1.5), aEnb = n(-69.5, 80.5, 'path', 1.5);
  const ec = n(-45, 57.3, 'court', 9);
  L(ec, aEsb, aEst, aEc, aEnt, aEnb, ec); L(aEc, apE);
  const thW = n(-28, 47.8, 'path', 1.5), thWi = n(-17, 47.8, 'path', 1.5);
  L(ec, thW, thWi, th); L(ec, nc);
  // South: court, stairs to plateau, palaces
  const ts = n(14, -12, 'court', 8), thS = n(-2.7, -9, 'path', 1.5), thSi = n(-2.7, 0, 'path', 1.5);
  L(th, thSi, thS, ts);
  const ms0 = n(-70, 4, 'path', 1.5), ms1 = n(-70, -9, 'path', 2), ecS = n(-45, 10, 'path', 2);
  L(ec, ecS, ms0, ms1); L(ecS, n(-30, -12, 'path', 2), ts);
  const sp = n(-90, -60, 'court', 10), spN = n(-90, -14, 'path', 3);
  L(ms1, spN, sp);
  const taS = n(-157.5, -58, 'court', 6), taT = n(-157.5, -44, 'path', 1.5), taIn = n(-157.5, -25, 'court', 3);
  L(sp, n(-140, -60, 'path', 3), taS, taT, taIn);
  const gN = n(-115, -18, 'path', 2), gIn = n(-115, -33, 'court', 2);
  L(spN, gN, gIn);
  const haB = n(-110.5, -66, 'path', 2), hW0 = n(-119.5, -69, 'path', 1.5), hW1 = n(-119.5, -77.5, 'path', 1.5);
  const haP = n(-110.8, -80, 'path', 1.5), haIn = n(-110.8, -96.5, 'court', 6);
  L(sp, haB, hW0, hW1, haP, haIn);
  const tri0 = n(-52, 3, 'path', 2), triT = n(-52, -8, 'path', 1.5), triIn = n(-52, -20, 'court', 3);
  L(ecS, tri0, triT, triIn);
  const pdN = n(-65, -76, 'path', 2);
  L(sp, pdN, n(-65, -89, 'path', 1), n(-65, -98.5, 'court', 3));
  const sl0 = n(-55, -61, 'path', 2), sl1 = n(-37, -61, 'path', 2), hc = n(-16, -32, 'court', 8);
  L(sp, sl0, sl1, hc);
  const hs0 = n(-16, -10, 'path', 2), hs1 = n(-16, -20, 'path', 2);
  L(ts, hs0, hs1, hc);
  const hIn = n(-16.5, -50, 'court', 5);
  L(hc, n(-16.5, -40, 'path', 1.5), hIn);
  const tr0 = n(72, -10, 'path', 2), tr1 = n(72, -20, 'path', 2), trIn = n(72, -29, 'court', 2);
  L(ts, tr0, tr1, trIn);
}
