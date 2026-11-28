// Ambient world life: chariots & carts, brazier flames + lights, waving standards, birds.
import * as THREE from 'three';
import { chariot, cart, flame, flag, standardPole } from './models.js';
import { makeVoxelMaterials, sharedUniforms } from './voxel.js';
import { valueNoise } from './noise.js';

const W2 = (x, y, z) => new THREE.Vector3(x, z, -y);

export class Life {
  constructor(world, scene) {
    this.w = world; this.scene = scene;
    this.vehicles = [];
    this.buildVehicles();
    this.buildFire();
    this.buildBanners();
    this.buildBirds();
    this.sunset = 0;
  }

  buildVehicles() {
    const mats = makeVoxelMaterials(0.15);
    const geos = { chariot: chariot(), cart: cart() };
    const plan = [[0, 'chariot', 3.2, 0.0], [0, 'cart', 1.3, 0.45], [0, 'chariot', 3.0, 0.7], [1, 'cart', 1.2, 0.2], [1, 'chariot', 3.4, 0.65], [2, 'cart', 1.25, 0.5]];
    for (const [ri, kind, speed, start] of plan) {
      const r = this.w.chariotRoutes[ri];
      const pts = r.pts.map(([x, y]) => new THREE.Vector2(x, y));
      const segs = []; let L = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const l = a.distanceTo(b); segs.push([a, b, L, l]); L += l;
      }
      const mesh = new THREE.Mesh(geos[kind], mats);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.vehicles.push({ mesh, segs, L, s: start * L, speed, yaw: 0, kind });
    }
  }

  buildFire() {
    const br = this.w.braziers;
    const geo = flame();
    const mat = makeVoxelMaterials(0.1)[3];
    this.flameMat = mat;
    this.flames = new THREE.InstancedMesh(geo, mat, br.length);
    this.flames.frustumCulled = false;
    this.flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.flames);
    // warm point lights at the main entrances (visible at sunset)
    this.lights = [];
    for (const [x, y, z] of this.w.lights.slice(0, 16)) {
      const l = new THREE.PointLight(0xff9a40, 0, 26, 1.6);
      l.position.copy(W2(x, y, z));
      this.scene.add(l);
      this.lights.push(l);
    }
  }

  buildBanners() {
    const bn = this.w.banners;
    const pole = standardPole(), fl = flag();
    const mats = makeVoxelMaterials(0.1);
    this.poles = new THREE.InstancedMesh(pole, mats, bn.length);
    const fmats = makeVoxelMaterials(0.1, {
      key: 'flag',
      vertexBody: `
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
        float u = max(position.x, 0.0);
        transformed.z += sin(uTime * 4.2 + u * 2.6 + ph) * u * 0.16 + sin(uTime * 7.0 + u * 5.0) * u * 0.03;
        transformed.y -= u * u * 0.03;
        #endif`,
      vertexHead: '\nuniform float uTime;',
    });
    for (const m of fmats) m.side = THREE.DoubleSide;
    this.flags = new THREE.InstancedMesh(fl, fmats, bn.length);
    const m = new THREE.Matrix4();
    bn.forEach(([x, y, z], i) => {
      const g = this.w.groundAt(x, y, z + 2);
      const base = Math.max(z, g);
      m.makeTranslation(x, base, -y);
      this.poles.setMatrixAt(i, m);
      m.makeTranslation(x + 0.1, base + 6.2, -y);
      this.flags.setMatrixAt(i, m);
    });
    for (const o of [this.poles, this.flags]) { o.castShadow = true; this.scene.add(o); }
  }

  buildBirds() {
    // tiny white voxel birds: body + two wings (local z), wings flap in the vertex shader
    const parts = [new THREE.BoxGeometry(0.5, 0.16, 0.18), new THREE.BoxGeometry(0.22, 0.05, 0.5).translate(0, 0, 0.32), new THREE.BoxGeometry(0.22, 0.05, 0.5).translate(0, 0, -0.32), new THREE.BoxGeometry(0.12, 0.1, 0.1).translate(0.3, 0.04, 0)];
    const geo = mergeBoxes(parts);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.7 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = sharedUniforms.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = dot(instanceMatrix[3].xyz, vec3(0.31, 0.17, 0.23));
          float wz = abs(transformed.z);
          if (wz > 0.1) transformed.y += sin(uTime * 8.0 + ph) * (wz - 0.08) * 0.9;`);
    };
    mat.customProgramCacheKey = () => 'birds';
    const n = 34;
    this.birds = new THREE.InstancedMesh(geo, mat, n);
    this.birds.castShadow = false;
    this.birds.frustumCulled = false;
    this.birdData = [];
    for (let i = 0; i < n; i++) {
      const flock = i % 2;
      this.birdData.push({
        cx: flock ? -130 : -100, cy: flock ? 57 : 90, r: 26 + Math.random() * 34, h: 52 + Math.random() * 22,
        w: (0.12 + Math.random() * 0.08) * (flock ? 1 : -1), a: Math.random() * Math.PI * 2, bob: Math.random() * 6,
      });
    }
    this.scene.add(this.birds);
  }

  update(dt, t) {
    sharedUniforms.uTime.value = t;
    // vehicles
    for (const v of this.vehicles) {
      v.s = (v.s + v.speed * dt) % v.L;
      let seg = v.segs[0];
      for (const sg of v.segs) if (v.s >= sg[2] && v.s < sg[2] + sg[3]) { seg = sg; break; }
      const [a, b, s0, l] = seg;
      const u = (v.s - s0) / l;
      const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
      const yaw = Math.atan2(b.y - a.y, b.x - a.x);
      v.yaw = lerpA(v.yaw, yaw, Math.min(1, dt * 3));
      const g = this.w.groundAt(x, y, 1.5);
      const bob = Math.abs(Math.sin(t * (v.kind === 'chariot' ? 9 : 4) + s0)) * 0.05;
      v.mesh.position.set(x, g + bob, -y);
      v.mesh.rotation.y = v.yaw;
    }
    // flames: flicker; bigger and brighter at sunset
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const base = 0.75 + this.sunset * 0.55;
    this.w.braziers.forEach(([x, y, z], i) => {
      const n1 = valueNoise(t * 7 + i * 3.1, i * 1.7), n2 = valueNoise(t * 11 + i, 5.3 + i);
      s.set(base * (0.85 + n2 * 0.3), base * (0.7 + n1 * 0.7), base * (0.85 + n2 * 0.3));
      q.setFromAxisAngle(up, t * 2 + i);
      p.set(x, z, -y);
      m.compose(p, q, s);
      this.flames.setMatrixAt(i, m);
    });
    this.flames.instanceMatrix.needsUpdate = true;
    this.flameMat.color.setScalar(1.4 + this.sunset * 2.4);
    this.lights.forEach((l, i) => { l.intensity = this.sunset * (30 + valueNoise(t * 9, i * 4.1) * 18); });
    // birds circling high above the Apadana
    const bp = new THREE.Vector3(), bq = new THREE.Quaternion(), bs = new THREE.Vector3(1.0, 1.0, 1.0);
    const e = new THREE.Euler();
    this.birdData.forEach((b, i) => {
      b.a += b.w * dt;
      const x = b.cx + Math.cos(b.a) * b.r, y = b.cy + Math.sin(b.a) * b.r;
      const h = b.h + Math.sin(t * 0.4 + b.bob) * 3;
      bp.set(x, h, -y);
      const heading = b.a + Math.sign(b.w) * Math.PI / 2;
      e.set(0, heading, -Math.sign(b.w) * 0.35, 'YXZ');
      bq.setFromEuler(e);
      m.compose(bp, bq, bs);
      this.birds.setMatrixAt(i, m);
    });
    this.birds.instanceMatrix.needsUpdate = true;
  }
}

function mergeBoxes(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3); nrm.set(g.attributes.normal.array, vo * 3);
    for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo;
    vo += g.attributes.position.count; io += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
function lerpA(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
