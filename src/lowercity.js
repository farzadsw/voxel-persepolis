// Zone D: the lower western plain. Ceremonial avenue, chahar-bagh gardens fed by water
// channels, market pavilions, mudbrick administrative quarter, royal encampment, fields.
import { PAL } from './palette.js';
import { K } from './planner.js';
import { PLAIN, STAIR, WORLD, inPoly } from './site.js';
import { mulberry32, hash2, fbm } from './noise.js';

export function buildLowerCity(b) {
  const { P, T } = b;
  const rnd = mulberry32(1357);
  const A = PLAIN;
  const ay = A.avenueY, aw = A.avenueW / 2;

  // ---- roads (reserved first: everything else must route around them)
  const avenue = [A.avenueX[0], ay - aw, A.avenueX[1], ay + aw];
  P.must('Ceremonial avenue', avenue, K.PATH);
  T.paintRect(avenue, (x, y) => (Math.abs(y + 0.5 - ay) < 3.5 ? (((x >> 1) + (y >> 1)) & 1 ? PAL.processional : PAL.paving) : Math.abs(y + 0.5 - ay) < 4.5 ? PAL.limestoneDark : PAL.road), 0);
  P.must('Stair forecourt', A.forecourt, K.PLAZA);
  T.paintRect(A.forecourt, (x, y) => (hash2(x >> 1, y >> 1, 4) > 0.5 ? PAL.paving : PAL.paving2), 0);
  const nsRoad = [A.roadNS - 3, WORLD.y0 + 20, A.roadNS + 3, WORLD.y1 - 20];
  P.reserve('North-south road', [nsRoad[0], nsRoad[1], nsRoad[2], ay - aw], K.PATH);
  P.reserve('North-south road N', [nsRoad[0], ay + aw, nsRoad[2], nsRoad[3]], K.PATH);
  T.paintRect(nsRoad, (x, y) => (hash2(x, y, 8) > 0.5 ? PAL.road : PAL.road2), 0, (x, y) => !(y > ay - aw && y < ay + aw));
  const cross = [A.roadNS + 3, A.crossRoadY - 3, -236, A.crossRoadY + 3];
  P.reserve('Cross road', cross, K.PATH);
  T.paintRect(cross, (x, y) => (hash2(x, y, 9) > 0.5 ? PAL.road : PAL.road2), 0);
  // feeder lane from the cross road along the terrace foot to the forecourt
  const foot = [-236, A.crossRoadY - 3, -230, 160];
  P.reserve('Terrace foot road', foot, K.PATH);
  T.paintRect(foot, PAL.road, 0);

  // ---- main canal (N-S), bridged where roads cross
  const cx0 = A.canalX - 2, cx1 = A.canalX + 2;
  const canalSegs = [[WORLD.y0 + 30, A.crossRoadY - 3], [A.crossRoadY + 3, ay - aw], [ay + aw, WORLD.y1 - 20]];
  for (const [y0, y1] of canalSegs) {
    P.reserve('Royal canal', [cx0 - 1, y0, cx1 + 1, y1], K.WATER);
    channel(b, cx0, y0, cx1, y1, 'y');
  }
  for (const [y0, y1] of [[A.crossRoadY - 3, A.crossRoadY + 3], [ay - aw, ay + aw]]) {
    channelWater(b, cx0, y0, cx1, y1);
    b.box(cx0 - 1, y0, cx1 + 1, y1, -0.5, 0, PAL.limestone); // bridge deck
    b.box(cx0 - 1, y0, cx1 + 1, y0 + 0.5, 0, 1, PAL.limestoneDark);
    b.box(cx0 - 1, y1 - 0.5, cx1 + 1, y1, 0, 1, PAL.limestoneDark);
  }

  // ---- the two chahar-bagh gardens
  for (const [g, side] of [[A.gardenN, 1], [A.gardenS, -1]]) garden(b, g, side, rnd);

  // ---- avenue cypress rows (planner checks every tree)
  for (let x = A.avenueX[0] + 4; x < A.avenueX[1] - 2; x += 9) {
    for (const y of [ay - aw - 1.5, ay + aw + 1.5]) if (P.reserve('cypress', [x - 0.5, y - 0.5, x + 0.5, y + 0.5], K.PLANT)) b.add(`cypress${(Math.round(x) & 3)}`, x, y, 0, (Math.round(x) & 3) * Math.PI / 2, 0.9 + hash2(x, y, 1) * 0.25);
  }
  // forecourt: braziers, guards, standards
  b.brazier(-232, 172, 0); b.brazier(-232, 196, 0);
  b.banners.push([-226, 166, 0.5], [-226, 202, 0.5]);
  b.guardPair(-230, 178, -230, 190, 0, Math.PI);

  market(b, rnd);
  adminQuarter(b, rnd);
  camp(b, rnd);
  fields(b);
  plainGraph(b);
}

// water channel: carved bed + water at 0.5 m grid + stone kerbs. axis = flow direction
function channel(b, x0, y0, x1, y1, axis) {
  b.T.paintRect([x0, y0, x1, y1], PAL.mud, -1);
  channelWater(b, x0, y0, x1, y1);
  if (axis === 'y') {
    b.box(x0 - 0.5, y0, x0, y1, -1, 0.5, PAL.limestone);
    b.box(x1, y0, x1 + 0.5, y1, -1, 0.5, PAL.limestone);
  } else {
    b.box(x0, y0 - 0.5, x1, y0, -1, 0.5, PAL.limestone);
    b.box(x0, y1, x1, y1 + 0.5, -1, 0.5, PAL.limestone);
  }
}
function channelWater(b, x0, y0, x1, y1) { b.box(x0, y0, x1, y1, -1, -0.5, (i, j, k) => ((i + k) % 5 ? PAL.water : PAL.waterDeep)); }

function garden(b, g, side, rnd) {
  const { P, T } = b;
  const [x0, y0, x1, y1] = g;
  const gx = (x0 + x1) / 2, gy = (y0 + y1) / 2;
  P.must('Chahar Bagh', g, K.GARDEN);
  // lawn + flowerbeds
  T.paintRect(g, (x, y) => {
    const h = hash2(x, y, 21);
    const nearCh = Math.abs(x + 0.5 - gx) < 5 || Math.abs(y + 0.5 - gy) < 5;
    if (nearCh && h > 0.75) return h > 0.88 ? PAL.flowerPink : PAL.flowerWhite;
    return h > 0.5 ? PAL.grass : PAL.grass2;
  }, 0);
  // enclosure wall with a gate toward the avenue
  const wall = b.mudbrick();
  b.ring(x0, y0, x1, y1, 1, 0, 3, wall);
  b.box(x0, y0, x1, y0 + 1, 3, 3.5, PAL.limestone); b.box(x0, y1 - 1, x1, y1, 3, 3.5, PAL.limestone);
  b.box(x0, y0, x0 + 1, y1, 3, 3.5, PAL.limestone); b.box(x1 - 1, y0, x1, y1, 3, 3.5, PAL.limestone);
  const gateY = side > 0 ? y0 : y1;
  b.clear(gx - 3, gateY - 0.5, gx + 3, gateY + 1.5, 0, 3.5);
  b.box(gx - 4, gateY - (side > 0 ? 0 : 1), gx - 3, gateY + (side > 0 ? 1 : 0), 0, 5, PAL.limestone);
  b.box(gx + 3, gateY - (side > 0 ? 0 : 1), gx + 4, gateY + (side > 0 ? 1 : 0), 0, 5, PAL.limestone);
  const path = side > 0 ? [gx - 3, 191, gx + 3, y0] : [gx - 3, y1, gx + 3, 177];
  P.reserve('Garden path', path, K.PATH);
  T.paintRect(path, PAL.paving, 0);
  // feeder from the canal, cross channels, central pool and pavilion
  const feed = [PLAIN.canalX + 2, gy - 1, x0, gy + 1];
  if (P.reserve('Garden feeder', feed, K.WATER, [K.WATER])) {
    channel(b, feed[0], feed[1], feed[2], feed[3], 'x');
    b.clear(feed[0], gy - 1, feed[0] + 0.5, gy + 1, -1, 0.5);
    channelWater(b, feed[0], gy - 1, feed[0] + 0.5, gy + 1);
  }
  b.clear(x0 - 0.01, gy - 1, x0 + 1, gy + 1, -1, 3.5);
  channel(b, x0 + 1, gy - 1, x1 - 1, gy + 1, 'x');
  channel(b, gx - 1, y0 + 1, gx + 1, y1 - 1, 'y');
  // walkways beside the channels
  T.paintRect([x0 + 1, gy - 3, x1 - 1, gy - 1], PAL.paving2, 0);
  T.paintRect([x0 + 1, gy + 1, x1 - 1, gy + 3], PAL.paving2, 0);
  T.paintRect([gx - 3, y0 + 1, gx - 1, y1 - 1], PAL.paving2, 0);
  T.paintRect([gx + 1, y0 + 1, gx + 3, y1 - 1], PAL.paving2, 0);
  // pool (clears the kerbs where the channels cross)
  b.clear(gx - 7, gy - 7, gx + 7, gy + 7, -1, 0.5);
  T.paintRect([gx - 7, gy - 7, gx + 7, gy + 7], PAL.mud, -1);
  channelWater(b, gx - 7, gy - 7, gx + 7, gy + 7);
  b.ring(gx - 7.5, gy - 7.5, gx + 7.5, gy + 7.5, 0.5, -1, 0.5, PAL.limestone);
  // island pavilion (kiosk) with four slender columns and a cedar roof
  b.box(gx - 3.5, gy - 3.5, gx + 3.5, gy + 3.5, -1, 0.5, PAL.limestone);
  b.floor(gx - 3.5, gy - 3.5, gx + 3.5, gy + 3.5, 1, PAL.floorRed);
  for (const dx of [-2.5, 2.5]) for (const dy of [-2.5, 2.5]) b.add('colPavilion', gx + dx, gy + dy, 1, 0);
  b.box(gx - 4, gy - 4, gx + 4, gy + 4, 5.2, 5.7, PAL.cedarDark);
  b.box(gx - 3.5, gy - 3.5, gx + 3.5, gy + 3.5, 5.7, 6.2, PAL.cedar);
  b.box(gx - 2, gy - 2, gx + 2, gy + 2, 6.2, 6.7, PAL.turquoise);
  b.box(gx - 0.5, gy - 0.5, gx + 0.5, gy + 0.5, 6.7, 7.7, PAL.gold);
  P.reserve('Garden pavilion', [gx - 8, gy - 8, gx + 8, gy + 8], K.BUILDING, [K.GARDEN, K.WATER]);
  // orchards in the four quadrants: pomegranate & fig rows, cypress along the channels
  let ri = 0;
  for (let x = x0 + 5; x < x1 - 4; x += 5.5) {
    for (let y = y0 + 5; y < y1 - 4; y += 5.5) {
      if (Math.abs(x - gx) < 6 || Math.abs(y - gy) < 6) continue;
      if (Math.abs(x - gx) < 10 && Math.abs(y - gy) < 10) continue;
      const kind = ((Math.round((y - y0) / 5.5)) & 1) ? 'fig' : 'pom';
      b.add(`${kind}${ri++ & 3}`, x + (rnd() - 0.5), y + (rnd() - 0.5), 0, Math.floor(rnd() * 4) * Math.PI / 2, 0.85 + rnd() * 0.35);
    }
  }
  for (let x = x0 + 4; x < x1 - 3; x += 6) for (const y of [gy - 4, gy + 4]) if (Math.abs(x - gx) > 9) b.add(`cypress${ri++ & 3}`, x, y, 0, 0, 0.75 + rnd() * 0.2);
  for (let y = y0 + 4; y < y1 - 3; y += 6) for (const x of [gx - 4, gx + 4]) if (Math.abs(y - gy) > 9) b.add(`cypress${ri++ & 3}`, x, y, 0, 0, 0.75 + rnd() * 0.2);
  b.braziers.push([gx - 3.2, gy - 3.2, 1.6]);
  b.gardenNodes = b.gardenNodes ?? [];
  b.gardenNodes.push({ gx, gy, side, gateY, y0, y1, x0, x1 });
}

// reserve a straight walking corridor of width w (1 m cells) between two points
function corridor(P, xa, ya, xb, yb, w) {
  const L = Math.hypot(xb - xa, yb - ya);
  for (let s = 0; s <= L; s += 0.5) {
    const x = xa + ((xb - xa) * s) / L, y = ya + ((yb - ya) * s) / L;
    for (let dx = -w / 2; dx <= w / 2; dx += 1) for (let dy = -w / 2; dy <= w / 2; dy += 1) {
      const cx = Math.floor(x + dx), cy = Math.floor(y + dy);
      if (P.kindAt(cx + 0.5, cy + 0.5) === 0) P.reserve('Market aisle', [cx, cy, cx + 1, cy + 1], K.PATH);
    }
  }
}

function market(b, rnd) {
  const { P, T } = b;
  const [x0, y0, x1, y1] = PLAIN.market;
  T.paintRect(PLAIN.market, (x, y) => (hash2(x, y, 31) > 0.6 ? PAL.road2 : PAL.road), 0);
  const awn = [[PAL.crimson, PAL.cloth], [PAL.royalBlue, PAL.cloth], [PAL.saffron, PAL.white], [PAL.greenCloth, PAL.cloth], [PAL.purple, PAL.glazeYellow], [PAL.turquoise, PAL.white]];
  const goods = [PAL.terracotta, PAL.saffron, PAL.crimson, PAL.royalBlue, PAL.glazeYellow, PAL.pomegranate, PAL.cloth, PAL.bronze];
  let placed = 0;
  // rows of stalls around a central fountain square
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  P.reserve('Market fountain square', [mx - 7, my - 7, mx + 7, my + 7], K.PLAZA);
  // aisles along the walking routes (nodes in plainGraph), kept free of stalls
  for (const [ax, ay2, bx, by2] of [[-266, y1 + 3, mx, my + 9], [mx, my + 9, x0 + 10, y0 + 12], [mx, my + 9, x1 - 10, y0 + 25]]) corridor(P, ax, ay2, bx, by2, 3);
  b.ring(mx - 2.5, my - 2.5, mx + 2.5, my + 2.5, 0.5, 0, 1, PAL.limestone);
  b.box(mx - 2, my - 2, mx + 2, my + 2, 0, 0.5, PAL.water);
  b.box(mx - 0.5, my - 0.5, mx + 0.5, my + 0.5, 0, 2, PAL.limestone);
  for (let y = y0 + 2; y < y1 - 3; y += 7.5) {
    for (let x = x0 + 2; x < x1 - 4; x += 5.5) {
      const w = 4, d = 3;
      const sx = x + (rnd() - 0.5) * 0.5, sy = y + (rnd() - 0.5) * 0.5;
      const r = [sx, sy, sx + w, sy + d];
      if (!P.reserve('Market stall', r, K.BUILDING)) continue;
      const [ca, cb] = awn[Math.floor(rnd() * awn.length)];
      for (const [px, py] of [[sx, sy], [sx + w - 0.5, sy], [sx, sy + d - 0.5], [sx + w - 0.5, sy + d - 0.5]]) b.box(px, py, px + 0.5, py + 0.5, 0, 2.5, PAL.timber);
      b.box(sx - 0.5, sy - 0.5, sx + w + 0.5, sy + d + 0.5, 2.5, 3, (i, j, k) => (i & 1 ? ca : cb));
      b.box(sx + 0.5, sy + d - 1.5, sx + w - 0.5, sy + d - 0.5, 0, 1, PAL.cedar);
      for (let q = 0; q < 3; q++) {
        const gx = sx + 0.5 + q * 1.1;
        b.box(gx, sy + d - 1.5, gx + 0.5, sy + d - 1, 1, 1.5, goods[Math.floor(rnd() * goods.length)]);
      }
      if (rnd() < 0.5) b.box(sx + 0.5, sy + 0.5, sx + 1.5, sy + 1.5, 0, 1, PAL.terracotta);
      placed++;
    }
  }
  b.marketStalls = placed;
}

function adminQuarter(b, rnd) {
  const { P, T } = b;
  const [x0, y0, x1, y1] = PLAIN.admin;
  T.paintRect(PLAIN.admin, (x, y) => (hash2(x, y, 41) > 0.5 ? PAL.road : PAL.earth), 0);
  const mud = b.mudbrick();
  P.reserve('Admin street', [-269, y0, -263, y1], K.PATH);
  P.reserve('Admin lane', [x0, 262, x1, 266], K.PATH, [K.PATH]);
  T.paintRect([-269, y0, -263, y1], PAL.road2, 0); T.paintRect([x0, 262, x1, 266], PAL.road2, 0);
  let tries = 0, made = 0;
  while (tries++ < 400 && made < 14) {
    const w = 12 + Math.floor(rnd() * 7) * 2, d = 10 + Math.floor(rnd() * 6) * 2;
    const bx = Math.round((x0 + rnd() * (x1 - x0 - w)) / 2) * 2, by = Math.round((y0 + rnd() * (y1 - y0 - d)) / 2) * 2;
    const r = [bx, by, bx + w, by + d];
    if (!P.free([bx - 3, by - 3, bx + w + 3, by + d + 3])) continue;
    P.reserve('Mudbrick office', r, K.BUILDING);
    const h = 4.5 + Math.floor(rnd() * 3);
    b.ring(bx, by, bx + w, by + d, 4, 0, h, mud);
    b.clear(bx + 4, by + 4, bx + w - 4, by + d - 4, 0, h);
    b.roof(bx, by, bx + w, by + d, h, 'mud');
    b.clear(bx + 4, by + 4, bx + w - 4, by + d - 4, h, h + 1, b.R);
    b.box(bx, by, bx + 0.5, by + d, h, h + 0.5, PAL.mudbrickDark);
    b.merlonRect(bx, by, bx + w, by + d, h, PAL.mudbrick2);
    // inner partitions + doors
    b.box(bx + 1, by + 0.5, bx + 1.5, by + d - 0.5, 0, h, mud);
    b.door('y', by, by + 4, bx + w / 2, 2, 0, 3, { frame: PAL.timber, lip: 0 });
    b.door('y', by + d - 4, by + d, bx + w / 2, 2, 0, 3, { frame: PAL.timber, lip: 0 });
    T.paintRect([bx + 4, by + 4, bx + w - 4, by + d - 4], PAL.earth2, 0);
    // courtyard tree
    if (rnd() < 0.6) b.add(`pom${made & 3}`, bx + w / 2, by + d / 2, 0, 0, 0.8);
    // a few with a wind-tower / upper storey
    if (rnd() < 0.4) { b.box(bx + 1, by + 1, bx + 4, by + 4, h, h + 3, mud); b.merlonRect(bx + 1, by + 1, bx + 4, by + 4, h + 3, PAL.mudbrick2); }
    made++;
  }
  b.adminCount = made;
}

function camp(b, rnd) {
  const { P, T } = b;
  const [x0, y0, x1, y1] = PLAIN.camp;
  T.paintRect(PLAIN.camp, (x, y) => { const n = fbm(x * 0.06, y * 0.06, 2, 51); return n > 0.62 ? PAL.grass2 : n > 0.42 ? PAL.earth : PAL.fieldDry; }, 0, (x, y) => P.kindAt(x, y) === K.FREE);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // central royal pavilion + ring of noble tents + soldiers' tents in rows
  P.reserve('Royal pavilion', [cx - 9, cy - 9, cx + 9, cy + 9]);
  b.add('pavilionRoyal', cx, cy, 0, Math.PI, 1);
  b.banners.push([cx - 10, cy + 10, 0], [cx + 10, cy + 10, 0]);
  b.brazier(cx - 4, cy + 12, 0); b.brazier(cx + 4, cy + 12, 0);
  b.guardPair(cx - 2.5, cy + 10.5, cx + 2.5, cy + 10.5, 0, -Math.PI / 2 + Math.PI);
  const kinds = ['pavilionBlue', 'pavilionRed', 'pavilionGold', 'pavilionGreen'];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const px = cx + Math.cos(a) * 28, py = cy + Math.sin(a) * 24;
    if (P.reserve('Noble pavilion', [px - 5, py - 5, px + 5, py + 5])) b.add(kinds[i % 4], px, py, 0, Math.atan2(-Math.cos(a), Math.sin(a)), 0.7);
  }
  const hx0 = x0 + 2, hy0 = y1 - 18, HL = PLAIN.roadNS - 3 - 2 - hx0;
  const horses = P.reserve('Horse lines', [hx0, hy0, hx0 + HL, hy0 + 12]);
  let k = 0;
  for (let x = x0 + 8; x < x1 - 6; x += 9) for (let y = y0 + 8; y < y1 - 6; y += 11) {
    if (Math.hypot(x - cx, (y - cy) * 1.15) < 42) continue;
    if (!P.reserve('Tent', [x - 3, y - 3, x + 3, y + 3])) continue;
    b.add(kinds[k++ % 4] + 'S', x, y, 0, Math.PI, 0.45 + rnd() * 0.1);
  }
  // horse lines with a fence
  if (horses) {
    for (let x = hx0; x <= hx0 + HL; x += 2) { b.box(x, hy0, x + 0.5, hy0 + 0.5, 0, 1.5, PAL.timber); b.box(x, hy0 + 11.5, x + 0.5, hy0 + 12, 0, 1.5, PAL.timber); }
    b.box(hx0, hy0, hx0 + HL, hy0 + 0.5, 1, 1.5, PAL.timber); b.box(hx0, hy0 + 11.5, hx0 + HL, hy0 + 12, 1, 1.5, PAL.timber);
    for (let i = 0; i < Math.floor((HL - 3) / 2.8); i++) b.add('horse', hx0 + 2 + i * 2.8, hy0 + 4 + (i % 2) * 4, 0, i % 3 === 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  b.campCenter = [cx, cy];
}

function fields(b) {
  const { T, P } = b;
  // Marvdasht fields: strips, irrigated green and harvested gold, wherever the plain is free
  for (let y = WORLD.y0; y < WORLD.y1; y++) for (let x = WORLD.x0; x < -205; x++) {
    if (P.kindAt(x + 0.5, y + 0.5) !== K.FREE) continue;
    if (inPoly(x, y) || T.height(x, y) !== 0) continue;
    const inTown = x > -440 && y > 60 && y < 320;
    if (inTown) continue;
    const fx = Math.floor((x + 1000) / 38), fy = Math.floor((y + 1000) / 26);
    const h = hash2(fx, fy, 61);
    if (h < 0.25) continue;
    const strip = Math.floor((h > 0.6 ? x : y) / 3) & 1;
    const n = fbm(x * 0.05, y * 0.05, 2, 9);
    const id = h > 0.75 ? (strip ? PAL.field : PAL.field2) : h > 0.5 ? (strip ? PAL.fieldDry : PAL.earth2) : (n > 0.5 ? PAL.field2 : PAL.grass2);
    // field boundary ditches
    const ex = (x + 1000) % 38, ey = (y + 1000) % 26;
    T.paintRect([x, y, x + 1, y + 1], ex === 0 || ey === 0 ? PAL.earthDark : id);
  }
}

function plainGraph(b) {
  const n = (x, y, k = 'path', r = 3) => b.node(x, y, k, r);
  const L = (...a) => b.link(...a);
  const ay = PLAIN.avenueY;
  const av = [-500, -468, -430, -365, -300, -266, -240].map((x) => n(x, ay, 'path', 4));
  L(...av);
  const fc = n(-215, ay, 'plaza', 9);
  L(av[av.length - 1], fc, b.stairNodes.sb);
  b.procStart = av[4];
  // gardens
  for (const g of b.gardenNodes) {
    const gateOut = n(g.gx, g.side > 0 ? g.gateY - 4 : g.gateY + 4, 'path', 2);
    const gateIn = n(g.gx - 2, g.side > 0 ? g.gateY + 3 : g.gateY - 3, 'path', 1);
    const sg = -g.side; // walkway side of the cross channel facing the gate
    const q1 = n(g.gx - 2, (g.gy + g.gateY) / 2, 'garden', 1.5), pool = n(g.gx - 2, g.gy + 9 * sg, 'garden', 1.5);
    const w1 = n(g.gx - 9, g.gy + 2 * sg, 'path', 1), q2 = n(g.gx - 32, g.gy + 2 * sg, 'garden', 1.2);
    const e1 = n(g.gx + 9, g.gy + 2 * sg, 'path', 1), q3 = n(g.gx + 32, g.gy + 2 * sg, 'garden', 1.2);
    L(av[3], gateOut, gateIn, q1, pool); L(pool, w1, q2); L(pool, e1, q3);
  }
  // market & admin quarter
  const [mx0, my0, mx1, my1] = PLAIN.market;
  const mIn = n(-266, my1 + 3, 'path', 3), mC = n((mx0 + mx1) / 2, (my0 + my1) / 2 + 9, 'market', 7);
  const m2 = n(mx0 + 10, my0 + 12, 'market', 6), m3 = n(mx1 - 10, my0 + 25, 'market', 6);
  L(av[5], mIn, mC, m2); L(mC, m3);
  const [ax0, ay0, ax1, ay1] = PLAIN.admin;
  const aIn = n(-266, ay0 - 1, 'path', 2), a1 = n(-266, 264, 'plaza', 2.5), a2 = n(-266, 305, 'plaza', 2.5), a3 = n(-286, 264, 'plaza', 2), a4 = n(-246, 264, 'plaza', 2);
  L(av[5], aIn, a1, a2); L(a3, a1, a4);
  // camp via the N-S road and the cross road
  const ns1 = n(PLAIN.roadNS, PLAIN.crossRoadY, 'path', 3), ns0 = n(PLAIN.roadNS, 120, 'path', 3);
  L(av[1], ns0, ns1);
  const [cx, cy] = b.campCenter;
  const cN = n(cx, 44, 'path', 3), cC = n(cx, cy + 14, 'plaza', 6), cW = n(cx - 55, 44.5, 'plaza', 3), cE = n(cx + 60, 44.5, 'plaza', 3);
  L(ns1, n(cx, PLAIN.crossRoadY, 'path', 3), cN, cC); L(cN, cW); L(cN, cE);
  const cr = n(-300, PLAIN.crossRoadY, 'path', 3), crE = n(-233, PLAIN.crossRoadY, 'path', 3), ft = n(-233, 150, 'path', 2);
  L(ns1, cr, crE, ft, fc);
  b.chariotRoutes = [
    { pts: [[-500, ay - 3], [-243, ay - 3], [-238, ay], [-243, ay + 3], [-500, ay + 3], [-505, ay]], loop: true },
    { pts: [[PLAIN.roadNS - 1.5, -300], [PLAIN.roadNS - 1.5, 320], [PLAIN.roadNS + 1.5, 320], [PLAIN.roadNS + 1.5, -300]], loop: true },
    { pts: [[PLAIN.roadNS + 4, PLAIN.crossRoadY - 1.5], [-240, PLAIN.crossRoadY - 1.5], [-240, PLAIN.crossRoadY + 1.5], [PLAIN.roadNS + 4, PLAIN.crossRoadY + 1.5]], loop: true },
  ];
}

export function scatterNature(b) {
  const { T, P } = b;
  const rnd = mulberry32(777);
  let scrubs = 0;
  // desert scrub on the mountain slopes and ledges
  for (let t = 0; t < 26000 && scrubs < 1600; t++) {
    const x = 110 + rnd() * (WORLD.x1 - 115), y = WORLD.y0 + 5 + rnd() * (WORLD.y1 - WORLD.y0 - 10);
    if (inPoly(x, y)) continue;
    const h = T.height(x, y);
    if (h < 3) continue;
    const sl = Math.max(Math.abs(T.height(x + 1, y) - h), Math.abs(T.height(x - 1, y) - h), Math.abs(T.height(x, y + 1) - h), Math.abs(T.height(x, y - 1) - h));
    if (sl > 1) continue;
    if (P.kindAt(x, y) !== K.FREE) continue;
    b.add(`scrub${scrubs & 3}`, x, y, h, Math.floor(rnd() * 4) * Math.PI / 2, 0.7 + rnd() * 0.8);
    scrubs++;
  }
  // scrub + lone trees on the open plain south of the town and at the terrace foot
  for (let t = 0; t < 4000; t++) {
    const x = WORLD.x0 + rnd() * (-200 - WORLD.x0), y = WORLD.y0 + rnd() * (WORLD.y1 - WORLD.y0);
    if (P.kindAt(x, y) !== K.FREE || T.height(x, y) !== 0 || inPoly(x, y)) continue;
    const m = T.M[T.i(x, y)];
    if (m !== PAL.earth && m !== PAL.earth2 && m !== PAL.earthDark) continue;
    if (rnd() < 0.12) b.add(`pom${t & 3}`, x, y, 0, 0, 0.8 + rnd() * 0.3);
    else if (rnd() < 0.4) b.add(`scrub${t & 3}`, x, y, 0, 0, 0.6 + rnd() * 0.5);
  }
  // cypresses in the terrace courts (along the processional ways)
  for (let y = 126; y < 166; y += 8) for (const x of [-153, -139.5]) if (P.reserve('court cypress', [x - 0.5, y - 0.5, x + 0.5, y + 0.5], K.PLANT)) b.add(`cypress${y & 3}`, x, y, 12, 0, 0.8);
  for (let y = 90; y < 146; y += 8) for (const x of [6.5, 22]) if (P.reserve('court cypress', [x - 0.5, y - 0.5, x + 0.5, y + 0.5], K.PLANT)) b.add(`cypress${y & 3}`, x, y, 12, 0, 0.8);
  for (let x = -60; x < -25; x += 7) for (const y of [51, 63]) if (P.reserve('court cypress', [x - 0.5, y - 0.5, x + 0.5, y + 0.5], K.PLANT)) b.add(`cypress${x & 3}`, x, y, 12, 0, 0.75);
  b.scrubCount = scrubs;
}

export { STAIR };
