// Building toolkit on the 0.5 m architecture grid. All coordinates are site plan
// metres (x east, y north) and elevations z in metres.
import { VoxelGrid } from './voxel.js';
import { PAL } from './palette.js';
import { hash3 } from './noise.js';

export const VS = 0.5;

export class Builder {
  constructor(terrain, planner) {
    this.T = terrain;
    this.P = planner;
    this.G = new VoxelGrid(VS); // walls, floors, stairs
    this.R = new VoxelGrid(VS); // roofs (toggleable)
    this.inst = new Map(); // model name -> [x, y, z, rotY, scale]
    this.braziers = [];
    this.guards = [];
    this.banners = [];
    this.nodes = [];
    this.edges = [];
    this.lights = [];
  }

  // --- raw fills
  box(x0, y0, x1, y1, z0, z1, v, g = this.G) {
    g.fillW(Math.min(x0, x1), Math.min(z0, z1), -Math.max(y0, y1), Math.max(x0, x1), Math.max(z0, z1), -Math.min(y0, y1), v);
  }
  clear(x0, y0, x1, y1, z0, z1, g = this.G) { this.box(x0, y0, x1, y1, z0, z1, 0, g); }
  // grid index -> plan coords helpers for pattern functions
  static px(i) { return (i + 0.5) * VS; }
  static py(k) { return -(k + 0.5) * VS; }

  add(name, x, y, z, rot = 0, scale = 1) {
    let l = this.inst.get(name);
    if (!l) this.inst.set(name, (l = []));
    l.push([x, y, z, rot, scale]);
  }

  // --- architecture primitives
  plasterWall(base = PAL.paleGrey) {
    return (i, j, k) => {
      const h = hash3(i >> 2, j >> 1, k >> 2);
      return h > 0.8 && base === PAL.paleGrey ? PAL.paleGrey2 : base;
    };
  }
  mudbrick() {
    return (i, j, k) => {
      const course = j;
      const off = (course & 1) * 1;
      const h = hash3((i + off) >> 1, course, (k + off) >> 1);
      return h > 0.7 ? PAL.mudbrick2 : h > 0.12 ? PAL.mudbrick : PAL.mudbrickDark;
    };
  }
  stoneBlocks(a = PAL.limestone, b = PAL.limestone2) {
    return (i, j, k) => {
      const off = (j & 1) * 2;
      return hash3((i + off) >> 2, j >> 1, (k + off) >> 2) > 0.5 ? a : b;
    };
  }

  // rectangular ring of walls (outer rect, thickness t)
  ring(x0, y0, x1, y1, t, z0, z1, v) {
    this.box(x0, y0, x1, y0 + t, z0, z1, v);
    this.box(x0, y1 - t, x1, y1, z0, z1, v);
    this.box(x0, y0 + t, x0 + t, y1 - t, z0, z1, v);
    this.box(x1 - t, y0 + t, x1, y1 - t, z0, z1, v);
  }

  // doorway through a wall. axis 'x': passage runs along x (wall is a N-S wall spanning x0..x1)
  // centre c (along the wall), width w, from z0 to z0+h. Dark stone frame + cavetto cornice.
  door(axis, a0, a1, c, w, z0, h, opts = {}) {
    const fr = opts.frame ?? PAL.basalt;
    const lip = opts.lip ?? 0.5;
    if (axis === 'x') {
      // wall spans x a0..a1 (thickness), door spans y c-w/2..c+w/2
      this.clear(a0 - 0.01, c - w / 2, a1 + 0.01, c + w / 2, z0, z0 + h);
      this.box(a0 - lip, c - w / 2 - 0.5, a1 + lip, c - w / 2, z0, z0 + h, fr);
      this.box(a0 - lip, c + w / 2, a1 + lip, c + w / 2 + 0.5, z0, z0 + h, fr);
      this.box(a0 - lip, c - w / 2 - 0.5, a1 + lip, c + w / 2 + 0.5, z0 + h, z0 + h + 1, fr);
      this.box(a0 - lip - 0.5, c - w / 2 - 1, a1 + lip + 0.5, c + w / 2 + 1, z0 + h + 1, z0 + h + 1.5, opts.cornice ?? fr);
    } else {
      this.clear(c - w / 2, a0 - 0.01, c + w / 2, a1 + 0.01, z0, z0 + h);
      this.box(c - w / 2 - 0.5, a0 - lip, c - w / 2, a1 + lip, z0, z0 + h, fr);
      this.box(c + w / 2, a0 - lip, c + w / 2 + 0.5, a1 + lip, z0, z0 + h, fr);
      this.box(c - w / 2 - 0.5, a0 - lip, c + w / 2 + 0.5, a1 + lip, z0 + h, z0 + h + 1, fr);
      this.box(c - w / 2 - 1, a0 - lip - 0.5, c + w / 2 + 1, a1 + lip + 0.5, z0 + h + 1, z0 + h + 1.5, opts.cornice ?? fr);
    }
  }
  // window / blind niche: like door but only `depth` into the wall from the outer face
  niche(axis, face, dir, c, w, z0, h, open = false) {
    const fr = PAL.basalt;
    const d = open ? 99 : 0.5;
    if (axis === 'x') {
      const a0 = dir > 0 ? face : face - d, a1 = dir > 0 ? face + d : face;
      if (open) this.clear(Math.min(a0, a1), c - w / 2, Math.max(a0, a1), c + w / 2, z0, z0 + h);
      else this.box(Math.min(a0, a1), c - w / 2, Math.max(a0, a1), c + w / 2, z0, z0 + h, PAL.basaltPolish);
      const f0 = dir > 0 ? face - 0.5 : face, f1 = dir > 0 ? face : face + 0.5;
      this.box(f0, c - w / 2 - 0.5, f1, c - w / 2, z0, z0 + h, fr);
      this.box(f0, c + w / 2, f1, c + w / 2 + 0.5, z0, z0 + h, fr);
      this.box(f0, c - w / 2 - 0.5, f1, c + w / 2 + 0.5, z0 + h, z0 + h + 0.5, fr);
      this.box(f0 - (dir > 0 ? 0.5 : 0), c - w / 2 - 1, f1 + (dir > 0 ? 0 : 0.5), c + w / 2 + 1, z0 + h + 0.5, z0 + h + 1, fr);
      this.box(f0, c - w / 2 - 0.5, f1, c + w / 2 + 0.5, z0 - 0.5, z0, fr);
    } else {
      const a0 = dir > 0 ? face : face - d, a1 = dir > 0 ? face + d : face;
      if (open) this.clear(c - w / 2, Math.min(a0, a1), c + w / 2, Math.max(a0, a1), z0, z0 + h);
      else this.box(c - w / 2, Math.min(a0, a1), c + w / 2, Math.max(a0, a1), z0, z0 + h, PAL.basaltPolish);
      const f0 = dir > 0 ? face - 0.5 : face, f1 = dir > 0 ? face : face + 0.5;
      this.box(c - w / 2 - 0.5, f0, c - w / 2, f1, z0, z0 + h, fr);
      this.box(c + w / 2, f0, c + w / 2 + 0.5, f1, z0, z0 + h, fr);
      this.box(c - w / 2 - 0.5, f0, c + w / 2 + 0.5, f1, z0 + h, z0 + h + 0.5, fr);
      this.box(c - w / 2 - 1, f0 - (dir > 0 ? 0.5 : 0), c + w / 2 + 1, f1 + (dir > 0 ? 0 : 0.5), z0 + h + 0.5, z0 + h + 1, fr);
      this.box(c - w / 2 - 0.5, f0, c + w / 2 + 0.5, f1, z0 - 0.5, z0, fr);
    }
  }

  // stepped (Achaemenid) merlons along a straight line from (xa,ya) to (xb,yb), base z
  merlonLine(xa, ya, xb, yb, z, id = PAL.limestone, period = 2) {
    const L = Math.hypot(xb - xa, yb - ya);
    const n = Math.max(1, Math.round(L / 0.5));
    for (let s = 0; s <= n; s++) {
      const t = s / n, x = xa + (xb - xa) * t, y = ya + (yb - ya) * t;
      const d = (t * L) % period;
      const xs = Math.floor(x / 0.5) * 0.5, ys = Math.floor(y / 0.5) * 0.5;
      if (d < period * 0.6) {
        this.box(xs, ys, xs + 0.5, ys + 0.5, z, z + 1, id);
        if (d > period * 0.12 && d < period * 0.48) this.box(xs, ys, xs + 0.5, ys + 0.5, z + 1, z + 1.5, id);
      }
    }
  }
  merlonRect(x0, y0, x1, y1, z, id) {
    this.merlonLine(x0, y0 + 0.25, x1, y0 + 0.25, z, id);
    this.merlonLine(x0, y1 - 0.25, x1, y1 - 0.25, z, id);
    this.merlonLine(x0 + 0.25, y0, x0 + 0.25, y1, z, id);
    this.merlonLine(x1 - 0.25, y0, x1 - 0.25, y1, z, id);
  }

  // glazed brick frieze on the outer face of a rectangle (one voxel thick, 3 rows)
  friezeRect(x0, y0, x1, y1, z, style = 0) {
    const pat = (u, row) => {
      if (row === 0 || row === 2) return PAL.turquoise;
      const m = u % 4;
      if (style === 1) return m === 0 ? PAL.glazeYellow : m === 2 ? PAL.glazeWhite : PAL.lapis;
      return m === 0 ? PAL.glazeWhite : m === 2 ? PAL.glazeYellow : PAL.lapisDark;
    };
    const f = (i, j, k) => pat(Math.abs(i + k), (j - Math.round(z / VS)) % 3);
    this.box(x0, y0, x1, y0 + 0.5, z, z + 1.5, f);
    this.box(x0, y1 - 0.5, x1, y1, z, z + 1.5, f);
    this.box(x0, y0, x0 + 0.5, y1, z, z + 1.5, f);
    this.box(x1 - 0.5, y0, x1, y1, z, z + 1.5, f);
  }

  // flat roof slab in the roof grid: cedar coffered beams, or mud
  roof(x0, y0, x1, y1, z, kind = 'cedar') {
    if (kind === 'mud') {
      this.box(x0, y0, x1, y1, z, z + 1, (i, j, k) => (hash3(i >> 2, 0, k >> 2) > 0.5 ? PAL.roofMud : PAL.roofMud2), this.R);
      return;
    }
    this.box(x0, y0, x1, y1, z, z + 1, (i, j, k) => ((i >> 1) + (k >> 1)) & 1 ? PAL.cedar : PAL.cedar2, this.R);
    // coffer grid of raised beams
    const step = 3;
    for (let x = x0 + 1; x < x1 - 0.5; x += step) this.box(x, y0, x + 0.5, y1, z + 1, z + 1.5, PAL.cedarDark, this.R);
    for (let y = y0 + 1; y < y1 - 0.5; y += step) this.box(x0, y, x1, y + 0.5, z + 1, z + 1.5, PAL.cedarDark, this.R);
    // edge fascia
    this.box(x0, y0, x1, y0 + 0.5, z + 1, z + 1.5, PAL.cedarLight, this.R);
    this.box(x0, y1 - 0.5, x1, y1, z + 1, z + 1.5, PAL.cedarLight, this.R);
    this.box(x0, y0, x0 + 0.5, y1, z + 1, z + 1.5, PAL.cedarLight, this.R);
    this.box(x1 - 0.5, y0, x1, y1, z + 1, z + 1.5, PAL.cedarLight, this.R);
  }

  floor(x0, y0, x1, y1, z, id = PAL.paving) {
    const f = typeof id === 'function' ? id : (i, j, k) => (hash3(i >> 2, 7, k >> 2) > 0.5 ? id : (id === PAL.floorRed ? PAL.terracotta2 : PAL.paving2));
    this.box(x0, y0, x1, y1, z - 0.5, z, f);
  }

  // solid stair block ascending toward `dir` ('N','S','E','W'), from zb to zt, filled down to base
  stairs(x0, y0, x1, y1, zb, zt, dir, base = null, id = PAL.limestone) {
    const n = Math.max(1, Math.round((zt - zb) / VS));
    const along = dir === 'N' || dir === 'S';
    const lo = along ? y0 : x0, hi = along ? y1 : x1;
    const L = hi - lo;
    base = base ?? zb - 0.5;
    for (let p = 0; p < L - 1e-6; p += VS) {
      const t = dir === 'N' || dir === 'E' ? p + VS * 0.5 : L - p - VS * 0.5;
      const step = Math.min(n, Math.floor((t / L) * n) + 1);
      const z = zb + step * VS;
      const a = lo + p;
      const col = (i, j, k) => (j === Math.round(z / VS) - 1 ? (step & 1 ? PAL.limestone : PAL.limestone2) : id);
      if (along) this.box(x0, a, x1, a + VS, base, z, col);
      else this.box(a, y0, a + VS, y1, base, z, col);
    }
  }

  // pedestal fire altar + flame at (x,y,z)
  brazier(x, y, z) {
    this.add('brazier', x, y, z, 0);
    this.braziers.push([x, y, z + 1.32]);
  }
  guardPair(x0, y0, x1, y1, z, face) { this.guards.push([x0, y0, z, face], [x1, y1, z, face]); }

  // waypoint graph
  node(x, y, kind = 'path', r = 2, extra = {}) {
    const id = this.nodes.length;
    this.nodes.push({ id, x, y, kind, r, ...extra });
    return id;
  }
  link(...ids) { for (let i = 0; i + 1 < ids.length; i++) this.edges.push([ids[i], ids[i + 1]]); }
  chain(points, kind = 'path', r = 2) {
    const ids = points.map(([x, y, k, rr]) => this.node(x, y, k ?? kind, rr ?? r));
    this.link(...ids);
    return ids;
  }
}
