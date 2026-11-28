// Sparse chunked voxel grid + greedy mesher with baked per-vertex ambient occlusion.
// Grid axes follow three.js: i = X (east), j = Y (up), k = Z (south).
import * as THREE from 'three';
import { PALETTE, matClass } from './palette.js';

const N = 32; // chunk edge
const NP = N + 2; // padded
const OFF = 4096; // chunk coord offset for keys

function ckey(cx, cy, cz) { return ((cx + OFF) * 8192 + (cy + OFF)) * 8192 + (cz + OFF); }

export class VoxelGrid {
  constructor(size = 1) {
    this.size = size; // world metres per voxel
    this.chunks = new Map();
  }
  chunk(cx, cy, cz, create) {
    const k = ckey(cx, cy, cz);
    let c = this.chunks.get(k);
    if (!c && create) {
      c = { cx, cy, cz, d: new Uint8Array(N * N * N), n: 0 };
      this.chunks.set(k, c);
    }
    return c;
  }
  get(i, j, k) {
    const c = this.chunks.get(ckey(i >> 5, j >> 5, k >> 5));
    if (!c) return 0;
    return c.d[((i & 31) * N + (j & 31)) * N + (k & 31)];
  }
  set(i, j, k, v) {
    const c = this.chunk(i >> 5, j >> 5, k >> 5, v !== 0);
    if (!c) return;
    c.d[((i & 31) * N + (j & 31)) * N + (k & 31)] = v;
  }
  // world-space helpers (metres). Boxes are [x0,x1) etc, snapped to the grid.
  w2i(x) { return Math.floor(x / this.size + 1e-6); }
  fillW(x0, y0, z0, x1, y1, z1, v) {
    const s = this.size;
    const i0 = Math.round(Math.min(x0, x1) / s), i1 = Math.round(Math.max(x0, x1) / s);
    const j0 = Math.round(Math.min(y0, y1) / s), j1 = Math.round(Math.max(y0, y1) / s);
    const k0 = Math.round(Math.min(z0, z1) / s), k1 = Math.round(Math.max(z0, z1) / s);
    this.fill(i0, j0, k0, i1, j1, k1, v);
  }
  fill(i0, j0, k0, i1, j1, k1, v) {
    for (let i = i0; i < i1; i++)
      for (let j = j0; j < j1; j++)
        for (let k = k0; k < k1; k++) this.set(i, j, k, typeof v === 'function' ? v(i, j, k) : v);
  }
  setW(x, y, z, v) { this.set(this.w2i(x), this.w2i(y), this.w2i(z), v); }
  getW(x, y, z) { return this.get(this.w2i(x), this.w2i(y), this.w2i(z)); }
  bounds() {
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (const c of this.chunks.values()) {
      a[0] = Math.min(a[0], c.cx); a[1] = Math.min(a[1], c.cy); a[2] = Math.min(a[2], c.cz);
      b[0] = Math.max(b[0], c.cx); b[1] = Math.max(b[1], c.cy); b[2] = Math.max(b[2], c.cz);
    }
    return [a, b];
  }
}

// ---- meshing -------------------------------------------------------------

const AO_CURVE = [0.52, 0.7, 0.86, 1.0];
const colR = new Float32Array(256), colG = new Float32Array(256), colB = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = new THREE.Color(PALETTE[i] ?? 0xff00ff);
  c.convertSRGBToLinear();
  colR[i] = c.r; colG[i] = c.g; colB[i] = c.b;
}

class QuadBuffer {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.idx = []; this.count = 0; }
}

const STRIDE = [NP * NP, NP, 1];
const OCC = new Uint8Array(256), NOAO = new Uint8Array(256);
for (let i = 1; i < 256; i++) { OCC[i] = matClass(i) === 2 ? 0 : 1; NOAO[i] = matClass(i) >= 2 ? 1 : 0; }

function solidFor(id, other) {
  // is face of `id` hidden by neighbour `other`?
  if (other === 0) return false;
  const a = matClass(id), b = matClass(other);
  if (b === 2) return a === 2; // water hides only water
  return true;
}

/**
 * Mesh a grid. Returns Map regionKey -> { [cls]: QuadBuffer }.
 * opts.skipDown: do not emit faces pointing -Y. opts.region: region size in chunks.
 */
export function meshGrid(grid, opts = {}) {
  const region = opts.region ?? 4;
  const skipDown = !!opts.skipDown;
  const s = grid.size;
  const ox = opts.origin?.[0] ?? 0, oy = opts.origin?.[1] ?? 0, oz = opts.origin?.[2] ?? 0;
  const out = new Map();
  const pad = new Uint8Array(NP * NP * NP);
  const mask = new Int32Array(N * N);
  const P = (i, j, k) => ((i + 1) * NP + (j + 1)) * NP + (k + 1);

  for (const ch of grid.chunks.values()) {
    // fill padded copy
    pad.fill(0);
    const d = ch.d;
    let any = false;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const base = (i * N + j) * N, pb = P(i, j, 0);
      for (let k = 0; k < N; k++) { const v = d[base + k]; pad[pb + k] = v; if (v) any = true; }
    }
    if (!any) continue;
    const gi = ch.cx * N, gj = ch.cy * N, gk = ch.cz * N;
    // borders
    for (let a = -1; a <= N; a++) for (let b = -1; b <= N; b++) {
      pad[P(-1, a, b)] = grid.get(gi - 1, gj + a, gk + b);
      pad[P(N, a, b)] = grid.get(gi + N, gj + a, gk + b);
      pad[P(a, -1, b)] = grid.get(gi + a, gj - 1, gk + b);
      pad[P(a, N, b)] = grid.get(gi + a, gj + N, gk + b);
      pad[P(a, b, -1)] = grid.get(gi + a, gj + b, gk - 1);
      pad[P(a, b, N)] = grid.get(gi + a, gj + b, gk + N);
    }
    const rk = `${Math.floor(ch.cx / region)},${Math.floor(ch.cz / region)}`;
    let bucket = out.get(rk);
    if (!bucket) { bucket = {}; out.set(rk, bucket); }

    const x = [0, 0, 0], q = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        if (skipDown && a === 1 && sgn < 0) continue;
        q[0] = q[1] = q[2] = 0; q[a] = sgn;
        for (x[a] = 0; x[a] < N; x[a]++) {
          // build mask
          let n = 0;
          const sa = STRIDE[a] * sgn, su = STRIDE[u], sv = STRIDE[v];
          for (x[v] = 0; x[v] < N; x[v]++) {
            for (x[u] = 0; x[u] < N; x[u]++, n++) {
              const pi = P(x[0], x[1], x[2]);
              const id = pad[pi];
              if (!id) { mask[n] = 0; continue; }
              const fi = pi + sa;
              const nb = pad[fi];
              if (solidFor(id, nb)) { mask[n] = 0; continue; }
              // AO at 4 corners, sampled in the air cell in front
              let aoPack = 255;
              if (!NOAO[id]) {
                const um = OCC[pad[fi - su]], up = OCC[pad[fi + su]];
                const vm = OCC[pad[fi - sv]], vp = OCC[pad[fi + sv]];
                const c0 = OCC[pad[fi - su - sv]], c1 = OCC[pad[fi + su - sv]];
                const c2 = OCC[pad[fi + su + sv]], c3 = OCC[pad[fi - su + sv]];
                const a0 = um && vm ? 0 : 3 - (um + vm + c0);
                const a1 = up && vm ? 0 : 3 - (up + vm + c1);
                const a2 = up && vp ? 0 : 3 - (up + vp + c2);
                const a3 = um && vp ? 0 : 3 - (um + vp + c3);
                aoPack = a0 | (a1 << 2) | (a2 << 4) | (a3 << 6);
              }
              mask[n] = id | (aoPack << 8);
            }
          }
          // greedy merge
          n = 0;
          for (let j = 0; j < N; j++) {
            for (let i = 0; i < N;) {
              const m = mask[n];
              if (!m) { i++; n++; continue; }
              let w = 1;
              while (i + w < N && mask[n + w] === m) w++;
              let h = 1, done = false;
              while (j + h < N) {
                for (let k = 0; k < w; k++) if (mask[n + k + h * N] !== m) { done = true; break; }
                if (done) break;
                h++;
              }
              // emit quad
              const id = m & 255, aoPack = (m >> 8) & 255;
              const cls = matClass(id);
              let qb = bucket[cls];
              if (!qb) qb = bucket[cls] = new QuadBuffer();
              const plane = x[a] + (sgn > 0 ? 1 : 0);
              const corner = (cu, cv) => {
                const p = [0, 0, 0];
                p[a] = plane; p[u] = cu; p[v] = cv;
                return [(gi + p[0]) * s + ox, (gj + p[1]) * s + oy, (gk + p[2]) * s + oz];
              };
              const vs = [corner(i, j), corner(i + w, j), corner(i + w, j + h), corner(i, j + h)];
              const aos = [aoPack & 3, (aoPack >> 2) & 3, (aoPack >> 4) & 3, (aoPack >> 6) & 3];
              const base = qb.count;
              const nrm = [0, 0, 0]; nrm[a] = sgn;
              for (let c = 0; c < 4; c++) {
                qb.pos.push(vs[c][0], vs[c][1], vs[c][2]);
                qb.nrm.push(nrm[0], nrm[1], nrm[2]);
                const f = cls >= 2 ? 1 : AO_CURVE[aos[c]];
                qb.col.push(colR[id] * f, colG[id] * f, colB[id] * f);
              }
              const flip = aos[0] + aos[2] < aos[1] + aos[3];
              if (sgn > 0) {
                if (!flip) qb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
                else qb.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
              } else {
                if (!flip) qb.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
                else qb.idx.push(base + 1, base + 3, base + 2, base + 1, base, base + 3);
              }
              qb.count += 4;
              for (let hh = 0; hh < h; hh++) for (let k = 0; k < w; k++) mask[n + k + hh * N] = 0;
              i += w; n += w;
            }
          }
        }
      }
    }
  }
  return out;
}

// unit = voxel size: store positions as Int16 voxel indices (the mesh is then scaled by
// `unit`) instead of Float32 metres, and colours as Uint8. Halves GPU memory, which is
// what phones run out of. Without `unit` (small hero models) positions stay Float32.
export function bucketToGeometry(bucket, unit = 0) {
  const classes = Object.keys(bucket).map(Number).sort();
  let total = 0, totalIdx = 0;
  for (const c of classes) { total += bucket[c].count; totalIdx += bucket[c].idx.length; }
  const pos = unit ? new Int16Array(total * 3) : new Float32Array(total * 3), nrm = new Int8Array(total * 3), col = new Uint8Array(total * 3);
  const idx = total > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);
  const geo = new THREE.BufferGeometry();
  let vo = 0, io = 0;
  for (const c of classes) {
    const b = bucket[c];
    if (unit) for (let i = 0; i < b.pos.length; i++) pos[vo * 3 + i] = Math.round(b.pos[i] / unit);
    else pos.set(b.pos, vo * 3);
    for (let i = 0; i < b.nrm.length; i++) nrm[vo * 3 + i] = b.nrm[i] * 127;
    for (let i = 0; i < b.col.length; i++) col[vo * 3 + i] = Math.round(Math.min(1, b.col[i]) * 255);
    for (let i = 0; i < b.idx.length; i++) idx[io + i] = b.idx[i] + vo;
    geo.addGroup(io, b.idx.length, c);
    vo += b.count; io += b.idx.length;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Mesh a whole grid into a list of THREE.Mesh (one per region). */
export function gridToMeshes(grid, materials, opts = {}) {
  const regions = meshGrid(grid, opts);
  const meshes = [];
  let tris = 0;
  for (const bucket of regions.values()) {
    if (!Object.keys(bucket).length) continue;
    const geo = bucketToGeometry(bucket, grid.size);
    tris += geo.index.count / 3;
    const m = new THREE.Mesh(geo, materials);
    m.scale.setScalar(grid.size); // geometry is in voxel units (materials made with { gridUnits: true })
    m.castShadow = opts.castShadow ?? true;
    m.receiveShadow = true;
    meshes.push(m);
  }
  return { meshes, tris };
}

/** Mesh a small model grid into one geometry (groups per material class), centred per opts.anchor. */
export function modelGeometry(grid, anchor = [0, 0, 0]) {
  const s = grid.size;
  const regions = meshGrid(grid, { region: 1e6, origin: [-anchor[0] * s, -anchor[1] * s, -anchor[2] * s] });
  // merge all buckets
  const merged = {};
  for (const b of regions.values()) for (const c of Object.keys(b)) {
    const src = b[c];
    const dst = merged[c] ?? (merged[c] = new QuadBuffer());
    const off = dst.count;
    for (const v of src.pos) dst.pos.push(v);
    for (const v of src.nrm) dst.nrm.push(v);
    for (const v of src.col) dst.col.push(v);
    for (const v of src.idx) dst.idx.push(v + off);
    dst.count += src.count;
  }
  return bucketToGeometry(merged);
}

// ---- materials -----------------------------------------------------------

const voxelHash = /* glsl */`
float vxHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
`;

export const sharedUniforms = { uTime: { value: 0 } };

function patchVoxel(mat, size, opts = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uVox = { value: opts.gridUnits ? 1 : size };
    sh.uniforms.uTime = sharedUniforms.uTime;
    sh.uniforms.uEdge = { value: opts.edge ?? 0.13 };
    sh.uniforms.uJit = { value: opts.jitter ?? 0.16 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxPos; varying vec3 vVoxN;' + (opts.vertexHead ?? ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVoxPos = position; vVoxN = normal;' + (opts.vertexBody ?? ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vVoxPos; varying vec3 vVoxN; uniform float uVox; uniform float uEdge; uniform float uJit; uniform float uTime;' + voxelHash)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 vp = vVoxPos / uVox;
          vec3 cell = floor(vp - vVoxN * 0.5 + 1e-4);
          float h = vxHash(cell);
          diffuseColor.rgb *= 1.0 - uJit * 0.5 + uJit * h;
          vec3 an = abs(vVoxN);
          vec3 f = fract(vp);
          vec2 t = an.x > 0.5 ? f.yz : (an.y > 0.5 ? f.xz : f.xy);
          vec3 fwv = fwidth(vp);
          vec2 fw = an.x > 0.5 ? fwv.yz : (an.y > 0.5 ? fwv.xz : fwv.xy);
          vec2 e = min(t, 1.0 - t);
          float lw = 0.045;
          vec2 l = 1.0 - smoothstep(vec2(lw) - fw * 0.5, vec2(lw) + fw * 0.5, e);
          float line = max(l.x, l.y) * (1.0 - smoothstep(0.12, 0.45, max(fw.x, fw.y)));
          diffuseColor.rgb *= 1.0 - uEdge * line;
          ${opts.fragColor ?? ''}
        }`);
    if (opts.patch) opts.patch(sh);
  };
  mat.customProgramCacheKey = () => `vox-${size}-${opts.key ?? ''}`;
  return mat;
}

export function makeVoxelMaterials(size, opts = {}) {
  const stone = patchVoxel(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.0 }), size, opts);
  const metal = patchVoxel(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.9, envMapIntensity: 1.4 }), size, { ...opts, jitter: 0.08, edge: 0.06, key: (opts.key ?? '') + 'm' });
  const water = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.88, envMapIntensity: 1.6 });
  water.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = sharedUniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform float uTime;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 p = vWPos.xz;
          float a = sin(p.x * 1.7 + uTime * 1.9) * 0.5 + sin(p.y * 2.3 - uTime * 1.3) * 0.5 + sin((p.x + p.y) * 3.1 + uTime * 2.7) * 0.3;
          float b = cos(p.y * 1.9 + uTime * 1.6) * 0.5 + cos((p.x - p.y) * 2.6 - uTime * 2.1) * 0.4;
          normal = normalize(normal + (viewMatrix * vec4(a * 0.07, 0.0, b * 0.07, 0.0)).xyz);
        }`);
  };
  water.customProgramCacheKey = () => 'water';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  glow.color.setScalar(2.2);
  return [stone, metal, water, glow];
}

/** Draw voxels into a model grid using simple primitive helpers (local voxel coords). */
export class Sculpt {
  constructor(size) { this.g = new VoxelGrid(size); }
  box(i0, j0, k0, i1, j1, k1, v) { this.g.fill(Math.round(i0), Math.round(j0), Math.round(k0), Math.round(i1), Math.round(j1), Math.round(k1), v); return this; }
  // ellipsoid with centre & radii in voxel units
  ell(cx, cy, cz, rx, ry, rz, v, cut) {
    for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++)
      for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++)
        for (let k = Math.floor(cz - rz); k <= Math.ceil(cz + rz); k++) {
          const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry, dz = (k + 0.5 - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1 && (!cut || cut(i, j, k))) this.g.set(i, j, k, typeof v === 'function' ? v(i, j, k) : v);
        }
    return this;
  }
  // vertical cylinder centred at (cx, cz), from j0 to j1, radius r (function of j allowed)
  cyl(cx, cz, j0, j1, r, v) {
    for (let j = j0; j < j1; j++) {
      const rr = typeof r === 'function' ? r(j) : r;
      for (let i = Math.floor(cx - rr - 1); i <= Math.ceil(cx + rr); i++)
        for (let k = Math.floor(cz - rr - 1); k <= Math.ceil(cz + rr); k++) {
          const dx = i + 0.5 - cx, dz = k + 0.5 - cz;
          if (dx * dx + dz * dz <= rr * rr) this.g.set(i, j, k, typeof v === 'function' ? v(i, j, k, dx, dz) : v);
        }
    }
    return this;
  }
  set(i, j, k, v) { this.g.set(i, j, k, v); return this; }
  geometry(anchor) { return modelGeometry(this.g, anchor); }
}
