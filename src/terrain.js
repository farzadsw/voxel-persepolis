// Terrain: Marvdasht plain (west), the Great Terrace, and the Kuh-e Rahmat cliffs (east).
// 1 m voxels. A heightmap + top-material map is computed first; the layout paints roads,
// gardens and channels into it; then build() turns it into a solid voxel skin.
import { VoxelGrid } from './voxel.js';
import { PAL } from './palette.js';
import { WORLD, inPoly, terraceLevel, STAIR, B } from './site.js';
import { fbm, ridged, smooth, hash2, clamp } from './noise.js';

export class Terrain {
  constructor() {
    this.x0 = WORLD.x0; this.y0 = WORLD.y0;
    this.w = WORLD.x1 - WORLD.x0; this.h = WORLD.y1 - WORLD.y0;
    this.H = new Int16Array(this.w * this.h);
    this.M = new Uint8Array(this.w * this.h); // top material
    this.S = new Uint8Array(this.w * this.h); // side style: 0 earth, 1 terrace wall, 2 cliff
    this.grid = new VoxelGrid(1);
  }
  i(x, y) {
    const i = Math.floor(x - this.x0), j = Math.floor(y - this.y0);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }
  height(x, y) { const i = this.i(x, y); return i < 0 ? 0 : this.H[i]; }
  mountainFoot(y) { return 116 + 0.00062 * (y - 40) * (y - 40); }
  mountainH(x, y, xf = this.mountainFoot(y)) {
    const d = x - xf;
    if (d <= -6) return 0;
    const r = ridged(x * 0.011, y * 0.011, 5, 11);
    const n = fbm(x * 0.03, y * 0.03, 3, 23);
    let mh = 16 * smooth(-6, 10, d) + Math.max(0, d) * (0.48 + 0.35 * n) + r * 34 * smooth(0, 80, d);
    mh += 6 * smooth(30, 120, d) * fbm(x * 0.05, y * 0.05, 2, 41);
    // the range levels off into a high plateau of ridges
    mh = mh > 120 ? 120 + (mh - 120) * 0.35 : mh;
    // limestone strata: ledges + cliff bands
    const band = 4.5 + 2 * fbm(x * 0.02, y * 0.02, 2, 7);
    const q = Math.floor(mh / band) * band;
    mh = q + (mh - q) * 0.28;
    return Math.min(mh, 190);
  }

  // Coarse 4 m voxel ring around the detailed world: the range continues north/south,
  // far hills close the western horizon, fields fill the Marvdasht plain.
  // S = block size: 4 m normally, 8 m on the Low tier (about 4x fewer triangles)
  buildOuter(ext = { x0: -1800, x1: 1500, y0: -1500, y1: 1600 }, S = 4) {
    const g = new VoxelGrid(S);
    const W = { x0: this.x0, x1: this.x0 + this.w, y0: this.y0, y1: this.y0 + this.h };
    for (let y = ext.y0; y < ext.y1; y += S) for (let x = ext.x0; x < ext.x1; x += S) {
      if (x >= W.x0 && x + S <= W.x1 && y >= W.y0 && y + S <= W.y1) continue;
      const cx = x + S / 2, cy = y + S / 2;
      let h = this.mountainH(cx, cy);
      // distant hills (west / south-west / north-west)
      const dw = Math.hypot(cx + 300, cy - 40);
      const hill = ridged(cx * 0.004, cy * 0.004, 4, 91) * 150 * smooth(1000, 1500, dw) * smooth(-200, 200, -cx - 400 + Math.abs(cy) * 0.2);
      h = Math.max(h, hill);
      const top = Math.round(h / S);
      const n = fbm(cx * 0.004, cy * 0.004, 3, 3);
      let id;
      if (h > 6) id = h > 60 && n > 0.55 ? PAL.cliff2 : n > 0.5 ? PAL.scree : PAL.cliff;
      else {
        const f = hash2(Math.floor((cx + 3000) / 52), Math.floor((cy + 3000) / 36), 61);
        id = f > 0.72 ? PAL.field : f > 0.5 ? PAL.fieldDry : f > 0.3 ? PAL.field2 : n > 0.5 ? PAL.earth2 : PAL.earth;
      }
      const gi = Math.round(x / S), gk = Math.round(-y / S) - 1;
      for (let k = Math.min(top - 2, -1); k < top; k++) g.set(gi, k, gk, k === top - 1 ? id : (h > 6 ? PAL.cliff3 : PAL.earthDark));
    }
    this.outer = g;
    return g;
  }

  compute() {
    const { w, h } = this;
    for (let j = 0; j < h; j++) {
      const y = this.y0 + j + 0.5;
      const xf = this.mountainFoot(y);
      for (let i = 0; i < w; i++) {
        const x = this.x0 + i + 0.5;
        const idx = j * w + i;
        let H = 0, M = 0, S = 0;
        // --- plain
        const pn = fbm(x * 0.012, y * 0.012, 3, 5);
        H = pn > 0.72 && x < -340 ? 1 : 0;
        M = pn > 0.55 ? PAL.earth2 : PAL.earth;
        // --- mountain
        if (x - xf > -6) {
          const mh = this.mountainH(x, y, xf);
          if (mh > H) {
            H = Math.round(mh);
            S = 2;
            M = PAL.scree;
          }
        }
        // --- terrace
        const lv = terraceLevel(x, y);
        if (lv !== null) {
          H = Math.max(lv, H > lv + 30 ? lv : lv);
          S = 1;
          const sx = Math.floor((x + 1000) / 2), sy = Math.floor((y + 1000) / 2);
          const hv = hash2(sx, sy, 9);
          M = hv > 0.66 ? PAL.paving2 : hv > 0.2 ? PAL.paving : PAL.paving3;
        }
        this.H[idx] = H; this.M[idx] = M; this.S[idx] = S;
      }
    }
    // Grand Stairway recess: plain level inside the stair block (stairs built at 0.5 m)
    this.paintRect([STAIR.zone[0], STAIR.zone[1], STAIR.zone[2], STAIR.zone[3]], PAL.road, 0);
    // rock-cut tomb ledges
    this.tombCut(B.tombN.x, B.tombN.y, 1);
    this.tombCut(B.tombS.x, B.tombS.y, 1);
    this.slopeMaterials();
  }

  // Cut a vertical west-facing cliff face with a ledge in front, for a tomb facade.
  tombCut(fx, fy, dir) {
    const ledge = Math.max(30, this.height(fx - 10, fy) + 4);
    this.tombLedge = this.tombLedge ?? {};
    this.tombLedge[`${fx},${fy}`] = ledge;
    for (let y = fy - 26; y <= fy + 26; y++)
      for (let x = fx - 22; x <= fx + 40; x++) {
        const idx = this.i(x, y); if (idx < 0) continue;
        const ay = Math.abs(y - fy);
        const t = 1 - smooth(16, 26, ay);
        if (x < fx) {
          // ledge platform in front of the facade
          if (x > fx - 14 && ay < 18) { this.H[idx] = Math.round(ledge); this.M[idx] = PAL.scree; this.S[idx] = 2; }
        } else {
          const want = ledge + 34 * t + (x - fx) * 0.6;
          if (this.H[idx] < want) this.H[idx] = Math.round(want);
          this.S[idx] = 2;
        }
      }
  }

  slopeMaterials() {
    const { w, h, H } = this;
    for (let j = 1; j < h - 1; j++)
      for (let i = 1; i < w - 1; i++) {
        const idx = j * w + i;
        if (this.S[idx] !== 2) continue;
        const hh = H[idx];
        const sl = Math.max(Math.abs(H[idx + 1] - hh), Math.abs(H[idx - 1] - hh), Math.abs(H[idx + w] - hh), Math.abs(H[idx - w] - hh));
        const n = fbm(i * 0.18, j * 0.18, 2, 77);
        if (sl >= 3) this.M[idx] = n > 0.5 ? PAL.cliff2 : PAL.cliff3;
        else if (sl === 2) this.M[idx] = n > 0.5 ? PAL.cliff : PAL.scree;
        else this.M[idx] = n > 0.68 ? PAL.scrubDry : n > 0.4 ? PAL.scree : PAL.cliff;
      }
  }

  // rect in plan metres [x0,y0,x1,y1]; height optional (null keeps)
  paintRect(rect, mat, height = null, onlyIf = null) {
    const [x0, y0, x1, y1] = rect;
    for (let y = Math.floor(Math.min(y0, y1)); y < Math.ceil(Math.max(y0, y1)); y++)
      for (let x = Math.floor(Math.min(x0, x1)); x < Math.ceil(Math.max(x0, x1)); x++) {
        const idx = this.i(x + 0.5, y + 0.5); if (idx < 0) continue;
        if (onlyIf && !onlyIf(x + 0.5, y + 0.5, idx)) continue;
        if (mat !== null) this.M[idx] = typeof mat === 'function' ? mat(x, y) : mat;
        if (height !== null) { this.H[idx] = height; if (this.S[idx] === 1 && height === 0) this.S[idx] = 0; }
      }
  }

  build() {
    const { w, h, H, M, S, grid } = this;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const idx = j * w + i;
        const top = H[idx];
        let lo = top;
        if (i > 0) lo = Math.min(lo, H[idx - 1]);
        if (i < w - 1) lo = Math.min(lo, H[idx + 1]);
        if (j > 0) lo = Math.min(lo, H[idx - w]);
        if (j < h - 1) lo = Math.min(lo, H[idx + w]);
        lo = Math.min(lo, top - 1) - 1;
        const X = this.x0 + i, Y = this.y0 + j; // plan coords of cell corner
        const gx = X, gz = -Y - 1; // grid indices (1 m voxels): Z = -y
        const style = S[idx];
        for (let k = lo; k < top; k++) {
          let id;
          if (k === top - 1) id = M[idx];
          else if (style === 1) {
            // dry-jointed limestone blocks, staggered courses
            const course = k;
            const off = (course & 1) * 1;
            const blk = Math.floor((X + Y + off + 4000) / 2.5);
            id = hash2(blk, course, 5) > 0.5 ? PAL.retaining : PAL.retaining2;
            if (k === top - 2) id = PAL.limestoneDark;
          } else if (style === 2) {
            const b = Math.floor((k + 3 * fbm(X * 0.05, Y * 0.05, 2, 3)) / 3);
            id = [PAL.cliff, PAL.cliff2, PAL.cliff3, PAL.cliff, PAL.cliffShadow, PAL.cliff2][((b % 6) + 6) % 6];
          } else id = k < top - 2 ? PAL.earthDark : PAL.earth2;
          grid.set(gx, k, gz, id);
        }
      }
  }
}

export { clamp };
