// Living city: ~300 tiny voxel citizens in ONE InstancedMesh.
// Agents walk a waypoint graph (stone paths, stairs, courts), snap to the voxel ground,
// pause in small conversation clusters, and envoy processions climb the Grand Stairway.
import * as THREE from 'three';
import { PAL, PALETTE } from './palette.js';
import { mulberry32 } from './noise.js';
import { sharedUniforms } from './voxel.js';

const lin = (id) => new THREE.Color(PALETTE[id]).convertSRGBToLinear();
const hex = (h) => new THREE.Color(h).convertSRGBToLinear();

const ROLES = {
  citizen: { robes: [0xe9e1cf, 0xd8c7a1, 0xc9a877, 0xb98a5a, 0xe2d6b8], heads: [0xc08c66, 0xa87452, 0xefe6d2, 0xe3d2ad], speed: [1.0, 1.35], dest: { market: 4, garden: 2, plaza: 3, court: 0.6 } },
  scribe: { robes: [0xf3efe4, 0xece4d0], heads: [0xf3efe4, 0xc08c66], speed: [0.9, 1.1], dest: { court: 2, plaza: 2, market: 1 } },
  noble: { robes: [0x5d2a6e, 0x9e1f2c, 0x2a3f8f, 0x6e2a50], heads: [0xe0b04a, 0xc08c66, 0x9e1f2c], speed: [0.8, 1.05], dest: { court: 4, garden: 2, plaza: 1 } },
  envoy: { robes: [0x2fa8a0, 0xe0952a, 0x2a3f8f, 0x9e1f2c, 0x5d8a3b], heads: [0xe8dcc0, 0xc0262f, 0x26529c, 0xc08c66], speed: [0.85, 1.1], dest: { court: 3, plaza: 2, market: 1 } },
  guard: { robes: [0x5d2a6e, 0xd9a83a, 0x2a3f8f], heads: [0xe2b04a, 0xe8dcc0], speed: [0, 0], dest: {} },
};

function personGeometry() {
  // 2-voxel stack (robe body + head) plus a spear only shown for Immortals
  const parts = [];
  const add = (w, h, d, x, y, z, part) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
    parts.push(g);
  };
  add(0.62, 1.12, 0.5, 0, 0.56, 0, 0); // robe
  add(0.46, 0.44, 0.46, 0, 1.34, 0, 1); // head / turban
  add(0.09, 2.6, 0.09, 0.12, 1.3, 0.38, 2); // spear shaft
  add(0.16, 0.24, 0.16, 0.12, 2.65, 0.38, 2); // gold tip
  return mergeGeometries(parts);
}

function mergeGeometries(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), part = new Float32Array(nv);
  const idx = new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3);
    nrm.set(g.attributes.normal.array, vo * 3);
    part.set(g.attributes.aPart.array, vo);
    for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo;
    vo += g.attributes.position.count; io += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

export class Population {
  constructor(world, opts = {}) {
    this.w = world;
    this.rnd = mulberry32(2024);
    this.max = opts.count ?? 330;
    const geo = personGeometry();
    this.headAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    this.guardAttr = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1);
    geo.setAttribute('aHead', this.headAttr);
    geo.setAttribute('aGuard', this.guardAttr);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 aHead; attribute float aGuard;')
        .replace('#include <color_vertex>', `#include <color_vertex>
          if (aPart > 0.5 && aPart < 1.5) vColor = aHead;
          else if (aPart > 1.5) vColor = vec3(0.78, 0.45, 0.08);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (aPart > 1.5 && aGuard < 0.5) transformed *= 0.0;`);
    };
    mat.customProgramCacheKey = () => 'people';
    this.mesh = new THREE.InstancedMesh(geo, mat, this.max);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color());
    this.buildGraph();
    this.agents = [];
    this.spawnAll();
    this.procTimer = 4;
    this.procCount = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this._up = new THREE.Vector3(0, 1, 0);
    this.scale = opts.scale ?? 1.25;
  }

  buildGraph() {
    const { nodes, edges } = this.w;
    this.adj = nodes.map(() => []);
    for (const [a, b] of edges) {
      const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
      this.adj[a].push([b, d]); this.adj[b].push([a, d]);
    }
    // keep the component reachable from the stair foot
    const seen = new Uint8Array(nodes.length);
    const st = [this.w.stairNodes.sb]; seen[st[0]] = 1;
    while (st.length) { const a = st.pop(); for (const [b] of this.adj[a]) if (!seen[b]) { seen[b] = 1; st.push(b); } }
    this.reach = seen;
    this.dests = {};
    for (const n of nodes) {
      if (!seen[n.id]) continue;
      (this.dests[n.kind] ??= []).push(n.id);
      // conversation spots within the node
      n.spots = [];
      const k = n.kind === 'path' ? 0 : Math.max(1, Math.round(n.r / 3));
      for (let i = 0, tries = 0; i < k && tries < 40; tries++) {
        const a = this.rnd() * Math.PI * 2, r = this.rnd() * n.r * 0.7;
        const sx = n.x + Math.cos(a) * r, sy = n.y + Math.sin(a) * r;
        if (this.w.blocked?.(sx, sy)) continue;
        n.spots.push([sx, sy, 0]); i++;
      }
    }
    this.unreached = nodes.filter((n) => !seen[n.id]).length;
  }

  route(from, to) {
    const n = this.w.nodes.length;
    const dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    dist[from] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === to) break;
      done[u] = 1;
      for (const [v, d] of this.adj[u]) if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; }
    }
    const path = [];
    for (let v = to; v >= 0 && v !== from; v = prev[v]) path.push(v);
    return path.reverse();
  }

  pickDest(role) {
    const w = ROLES[role].dest;
    let tot = 0;
    for (const [k, v] of Object.entries(w)) if (this.dests[k]) tot += v * this.dests[k].length ** 0.5;
    let r = this.rnd() * tot;
    for (const [k, v] of Object.entries(w)) {
      const l = this.dests[k]; if (!l) continue;
      r -= v * l.length ** 0.5;
      if (r <= 0) return l[Math.floor(this.rnd() * l.length)];
    }
    return this.w.stairNodes.sb;
  }

  newAgent(role, slot) {
    const R = ROLES[role], rnd = this.rnd;
    const a = {
      slot, role, x: 0, y: 0, z: 0, yaw: rnd() * 6.28, node: 0, path: [], tx: 0, ty: 0,
      state: 'walk', timer: 0, speed: R.speed[0] + rnd() * (R.speed[1] - R.speed[0]), phase: rnd() * 10, active: true, proc: null,
    };
    this.mesh.setColorAt(slot, hex(R.robes[Math.floor(rnd() * R.robes.length)]));
    const h = hex(R.heads[Math.floor(rnd() * R.heads.length)]);
    this.headAttr.setXYZ(slot, h.r, h.g, h.b);
    this.guardAttr.setX(slot, role === 'guard' ? 1 : 0);
    return a;
  }

  spawnAll() {
    const w = this.w, rnd = this.rnd;
    let slot = 0;
    // Immortals at doorways and staircases, in pairs
    for (const [x, y, z, face] of w.guards) {
      if (slot >= this.max) break;
      const a = this.newAgent('guard', slot++);
      a.x = x; a.y = y; a.z = w.groundAt(x, y, z + 1, 3); a.yaw = face; a.state = 'guard';
      this.agents.push(a);
    }
    this.guardCount = slot;
    // procession pool (hidden until used)
    this.procPool = [];
    for (let i = 0; i < 20 && slot < this.max; i++) {
      const a = this.newAgent('envoy', slot++);
      a.active = false; a.state = 'idle';
      this.agents.push(a); this.procPool.push(a);
    }
    // free citizens
    const roles = ['citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'scribe', 'noble', 'noble', 'envoy', 'envoy'];
    while (slot < this.max) {
      const role = roles[Math.floor(rnd() * roles.length)];
      const a = this.newAgent(role, slot++);
      const start = this.pickDest(role);
      const n = w.nodes[start];
      a.node = start;
      a.x = n.x + (rnd() - 0.5) * n.r; a.y = n.y + (rnd() - 0.5) * n.r;
      a.z = w.groundAt(a.x, a.y, 60, 70);
      this.startPause(a, n, rnd() * 4);
      this.agents.push(a);
    }
    this.mesh.instanceColor.needsUpdate = true;
    this.headAttr.needsUpdate = true; this.guardAttr.needsUpdate = true;
  }

  startPause(a, n, t) {
    a.state = 'pause';
    a.timer = t ?? 2 + this.rnd() * 3; // 2-5 s
    if (n.spots?.length) {
      const s = n.spots[Math.floor(this.rnd() * n.spots.length)];
      const ang = this.rnd() * Math.PI * 2, r = 0.8 + this.rnd() * 0.5;
      a.tx = s[0] + Math.cos(ang) * r; a.ty = s[1] + Math.sin(ang) * r;
      a.face = Math.atan2(s[1] - a.ty, s[0] - a.tx);
    } else { a.tx = a.x; a.ty = a.y; a.face = a.yaw; }
  }

  nextLeg(a) {
    if (!a.path.length) {
      if (a.proc) { a.active = false; a.state = 'idle'; a.proc = null; return; }
      const n = this.w.nodes[a.node];
      if (n.kind !== 'path' && a.state === 'walk') { this.startPause(a, n); return; }
      a.path = this.route(a.node, this.pickDest(a.role));
      if (!a.path.length) { this.startPause(a, n); return; }
    }
    a.node = a.path.shift();
    const n = this.w.nodes[a.node];
    const rr = a.proc ? 0.3 : Math.min(n.r, 2.5) * 0.65;
    a.tx = n.x + (this.rnd() - 0.5) * rr * 2; a.ty = n.y + (this.rnd() - 0.5) * rr * 2;
    a.state = 'walk';
  }

  spawnProcession() {
    const free = this.procPool.filter((a) => !a.active);
    const k = 3 + Math.floor(this.rnd() * 3);
    if (free.length < k) return;
    const W = this.w;
    const start = this.procCount++ === 0 ? W.stairNodes.sb : W.procStart;
    const route = this.route(start, W.apadanaNode);
    const garb = [[0x2fa8a0, 0xe8dcc0], [0x9e1f2c, 0xe0b04a], [0x2a3f8f, 0xe8dcc0], [0xe0952a, 0xc0262f], [0x5d2a6e, 0xe2b04a]][Math.floor(this.rnd() * 5)];
    const sn = W.nodes[start];
    for (let i = 0; i < k; i++) {
      const a = free[i];
      a.active = true; a.proc = true; a.role = 'envoy';
      a.x = sn.x - i * 1.7; a.y = sn.y; a.z = W.groundAt(a.x, a.y, 2);
      a.node = start; a.path = route.slice();
      a.speed = 0.95; a.state = 'wait'; a.timer = i * 1.8;
      a.tx = a.x; a.ty = a.y;
      this.mesh.setColorAt(a.slot, hex(i === 0 ? 0xe2b04a : garb[0]));
      const h = hex(garb[1]); this.headAttr.setXYZ(a.slot, h.r, h.g, h.b);
    }
    this.mesh.instanceColor.needsUpdate = true; this.headAttr.needsUpdate = true;
  }

  update(dt, t) {
    dt = Math.min(dt, 0.1);
    this.procTimer -= dt;
    if (this.procTimer <= 0) { this.spawnProcession(); this.procTimer = 28 + this.rnd() * 20; }
    const W = this.w, m = this._m, q = this._q, p = this._p, s = this._s;
    const sc = this.scale;
    for (const a of this.agents) {
      let bob = 0;
      if (!a.active) { m.makeScale(0, 0, 0); this.mesh.setMatrixAt(a.slot, m); continue; }
      if (a.state === 'guard') {
        bob = Math.sin(t * 0.7 + a.phase) * 0.01;
      } else if (a.state === 'wait') {
        a.timer -= dt;
        if (a.timer <= 0) this.nextLeg(a);
      } else {
        const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
        if (a.state === 'pause') {
          if (d > 0.08) { const st = Math.min(d, a.speed * 0.7 * dt); a.x += (dx / d) * st; a.y += (dy / d) * st; a.yaw = lerpAngle(a.yaw, Math.atan2(dy, dx), dt * 6); bob = Math.abs(Math.sin(t * 9 + a.phase)) * 0.07; }
          else a.yaw = lerpAngle(a.yaw, a.face, dt * 3);
          a.timer -= dt;
          if (a.timer <= 0) { a.path = []; a.state = 'resume'; this.nextLeg(a); if (a.state === 'pause') a.timer = 1 + this.rnd() * 2; }
        } else {
          if (d < 0.6) this.nextLeg(a);
          else {
            const st = Math.min(d, a.speed * dt);
            a.x += (dx / d) * st; a.y += (dy / d) * st;
            a.yaw = lerpAngle(a.yaw, Math.atan2(dy, dx), dt * 8);
            bob = Math.abs(Math.sin(t * 8.5 * a.speed + a.phase)) * 0.09;
          }
        }
        const g = W.groundAt(a.x, a.y, a.z);
        a.z += (g - a.z) * Math.min(1, dt * 12);
      }
      p.set(a.x, a.z + bob, -a.y);
      q.setFromAxisAngle(this._up, a.yaw);
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      this.mesh.setMatrixAt(a.slot, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  stats() {
    const active = this.agents.filter((a) => a.active).length;
    return { total: this.max, active, guards: this.guardCount, walking: this.agents.filter((a) => a.active && a.state === 'walk').length };
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}

export { lin, sharedUniforms };
