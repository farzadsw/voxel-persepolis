// Envoy's Journey: walk as the leader of a Nowruz delegation from the avenue on the plain,
// up the Grand Stairway, through the Gate of All Nations and the Apadana's north stair,
// to the King of Kings enthroned in the Apadana. Third-person: the orbit camera follows
// the player; WASD / arrows (or the on-screen joystick) walk relative to the view.
import * as THREE from 'three';
import { t, fmt } from './i18n.js';
import { WORLD } from './site.js';

export const NATIONS = [
  { id: 'lydia', robe: 0x9e1f2c, head: 0xe0b04a, flag: 0xe2b04a },
  { id: 'ionia', robe: 0x2a3f8f, head: 0xe8dcc0, flag: 0xf3efe4 },
  { id: 'babylon', robe: 0x2fa8a0, head: 0xc0262f, flag: 0x2fa8a0 },
  { id: 'bactria', robe: 0xe0952a, head: 0x6e4a2a, flag: 0xe0952a },
  { id: 'india', robe: 0xefe6d2, head: 0xe0952a, flag: 0xd9a83a },
  { id: 'ethiopia', robe: 0x5d8a3b, head: 0x3a2618, flag: 0x5d8a3b },
];

// stages: target in site coords, arrival radius, optional minimum elevation
const STAGES = [
  { key: 's0', x: -191, y: 184, r: 6 },
  { key: 's1', x: -183.7, y: 184, r: 4.5, zMin: 10 },
  { key: 's2', x: -146.3, y: 184.8, r: 6 },
  { key: 's3', x: -130.6, y: 117, r: 5, zMin: 13 },
  { key: 's4', x: -130.6, y: 63.5, r: 3.5 },
];
const THRONE = { x: -130.6, y: 57.3, r: 3.4 };
const WALK = 4.2, RUN = 8.5;

// merged voxel boxes with vertex colours: [w, h, d, x, y, z, colour]
function boxes(list) {
  const geos = list.map(([w, h, d, x, y, z, c]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
    const col = new THREE.Color(c).convertSRGBToLinear();
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); nrm.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const vcMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });

function personGeo(robe, head, gift) {
  return boxes([
    [0.64, 1.14, 0.52, 0, 0.57, 0, robe],
    [0.2, 0.5, 0.54, 0.0, 0.55, 0, new THREE.Color(robe).multiplyScalar(0.7).getHex()], // sash
    [0.46, 0.44, 0.46, 0, 1.36, 0, 0xc08c66],
    [0.5, 0.2, 0.5, 0, 1.62, 0, head], // cap / turban
    [0.36, 0.3, 0.36, 0.42, 0.9, 0, gift], // the gift, carried in front
  ]);
}

function throneGeo() {
  const G = 0xd9b866, P = 0x5d2a6e, C = 0x9e1f2c, S = 0xd8cdb4;
  const L = [
    [6.4, 0.25, 6.4, 0, 0.125, 0, 0xc9bfa6], [5.2, 0.5, 5.2, 0, 0.5, 0, S],
    [1.6, 0.04, 9, 0, 0.02, -7.4, C], // carpet to the north door
    [1.4, 0.9, 1.2, 0, 1.2, 0.3, G], [1.4, 2.1, 0.25, 0, 1.8, 0.95, G], // throne seat + back
    [0.3, 0.5, 0.9, -0.75, 1.75, 0.3, G], [0.3, 0.5, 0.9, 0.75, 1.75, 0.3, G], // arms
    [1.0, 0.25, 0.7, 0, 0.88, -0.75, G], // footstool
    [0.78, 1.05, 0.72, 0, 2.15, 0.35, P], [0.7, 0.5, 0.75, 0, 1.75, -0.2, P], // the king, seated
    [0.47, 0.47, 0.47, 0, 2.95, 0.35, 0xc08c66], [0.42, 0.34, 0.16, 0, 2.72, 0.08, 0x2a1e14],
    [0.52, 0.36, 0.52, 0, 3.36, 0.35, G], // crown
    [0.08, 1.7, 0.08, 0.55, 2.1, -0.15, G], [0.16, 0.16, 0.16, 0.55, 2.98, -0.15, G], // sceptre
  ];
  for (const sx of [-2.3, 2.3]) for (const sz of [-2.3, 2.3]) L.push([0.2, 5.2, 0.2, sx, 3.35, sz, G]);
  L.push([5.0, 0.3, 5.0, 0, 6.05, 0, C], [5.2, 0.16, 5.2, 0, 5.85, 0, G]); // canopy
  for (const sx of [-1.9, 1.9]) {
    L.push([0.64, 1.14, 0.52, sx, 1.32, -1.9, 0xd9a83a], [0.46, 0.44, 0.46, sx, 2.11, -1.9, 0xc08c66], [0.5, 0.2, 0.5, sx, 2.37, -1.9, 0xe8dcc0]);
    L.push([0.09, 2.6, 0.09, sx + 0.4, 2.05, -1.9, 0x8a6a3a], [0.16, 0.24, 0.16, sx + 0.4, 3.4, -1.9, G]); // Immortals with spears
    L.push([0.55, 0.9, 0.55, sx * 0.62, 0.95, -2.95, 0xb07a3a], [0.4, 0.25, 0.4, sx * 0.62, 1.5, -2.95, 0xff8a2a]); // incense burners
  }
  return boxes(L);
}

export class Envoy {
  constructor({ world, scene, camera, controls, pop, toast, onExit, onQuiz }) {
    Object.assign(this, { world, scene, camera, controls, pop, toast, onExit, onQuiz });
    this.active = false;
    this.ui = document.getElementById('mission');
    this.dlg = document.getElementById('dialog');
    this.stick = document.getElementById('stick');
    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.view = null; // 'choose' | 'walk' | 'done'
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { this.keys.add(k); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    this.bindStick();
  }

  bindStick() {
    const st = this.stick, knob = st.querySelector('.knob');
    let id = null;
    const set = (e) => {
      const r = st.getBoundingClientRect(), R = r.width / 2;
      let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
      const l = Math.hypot(dx, dy), m = R * 0.62;
      if (l > m) { dx *= m / l; dy *= m / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy.x = dx / m; this.joy.y = -dy / m;
    };
    st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); set(e); e.preventDefault(); });
    st.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.joy.x = this.joy.y = 0; knob.style.transform = ''; };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  }

  // --------------------------------------------------------------- UI
  open() {
    this.active = true;
    document.body.classList.add('m-envoy');
    this.view = 'choose';
    this.render();
  }

  render() {
    const touch = matchMedia('(hover: none)').matches;
    this.dlg.classList.remove('low');
    if (this.view === 'choose') {
      this.ui.classList.remove('on');
      this.dlg.innerHTML = `<h2>${t('mode.envoy')}</h2><p>${t('envoy.intro')}</p><h3>${t('envoy.choose')}</h3>
        <div class="nations">${NATIONS.map((n) => `<button data-n="${n.id}"><i style="background:#${n.robe.toString(16).padStart(6, '0')}"></i><b>${t('nation.' + n.id)}</b><span>${t('gift.' + n.id)}</span></button>`).join('')}</div>
        <p class="hint">${t(touch ? 'envoy.ctlTouch' : 'envoy.ctlMouse')}</p>
        <div class="row"><button class="ghost" data-a="cancel">${t('ui.cancel')}</button></div>`;
      this.dlg.classList.add('on');
      this.dlg.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => this.start(b.dataset.n)));
      this.dlg.querySelector('[data-a=cancel]').addEventListener('click', () => this.exit());
      return;
    }
    if (this.view === 'done') {
      const sec = Math.round(this.time);
      const tm = `${fmt(Math.floor(sec / 60))}:${fmt(sec % 60, { minimumIntegerDigits: 2 })}`;
      this.dlg.innerHTML = `<h2>${t('envoy.done')}</h2><p>${t('envoy.doneT', { gift: t('gift.' + this.nation.id) })}</p><p class="hint">${t('envoy.time', { t: tm })}</p>
        <div class="row"><button data-a="again">${t('envoy.again')}</button><button data-a="quiz">${t('envoy.toQuiz')}</button><button class="ghost" data-a="leave">${t('envoy.leave')}</button></div>`;
      this.dlg.classList.add('on', 'low');
      this.ui.classList.remove('on');
      this.dlg.querySelector('[data-a=again]').addEventListener('click', () => { this.teardown(); this.view = 'choose'; this.render(); });
      this.dlg.querySelector('[data-a=quiz]').addEventListener('click', () => { this.exit(); this.onQuiz(); });
      this.dlg.querySelector('[data-a=leave]').addEventListener('click', () => this.exit());
      return;
    }
    this.dlg.classList.remove('on');
    const st = STAGES[this.stage];
    // the card collapses to a one-line bar (step, goal, distance) so it does not cover the view
    this.ui.innerHTML = `<div class="top"><span class="step">${t('envoy.step', { i: this.stage + 1, n: STAGES.length })}</span><span class="mini">${t('envoy.' + st.key)}</span><span class="dist"></span>
      <button class="tog" data-a="tog" title="${t(this.minimized ? 'envoy.max' : 'envoy.min')}" aria-label="${t(this.minimized ? 'envoy.max' : 'envoy.min')}">${this.minimized ? '▾' : '▴'}</button></div>
      <h3>${t('envoy.' + st.key)}</h3><p>${this.stage === 0 ? t('envoy.you', { nation: t('nation.' + this.nation.id), gift: t('gift.' + this.nation.id) }) + ' ' : ''}${t('envoy.' + st.key + 't')}</p>
      <div class="row"><button class="ghost" data-a="leave">${t('envoy.leave')}</button></div>`;
    this.ui.classList.add('on');
    this.ui.classList.toggle('min', !!this.minimized);
    this.ui.querySelector('[data-a=leave]').addEventListener('click', () => this.exit());
    this.ui.querySelector('[data-a=tog]').addEventListener('click', (e) => { e.stopPropagation(); this.setMin(!this.minimized); });
    this.ui.onclick = () => { if (this.minimized) this.setMin(false); };
    this.distEl = this.ui.querySelector('.dist');
    this.lastD = null;
  }

  // collapse / expand the goal card; expanding (by hand or on a new step) restarts the
  // 10 s countdown to collapsing again
  setMin(m) {
    this.minimized = m;
    this.minT = m ? 0 : 10;
    this.render();
  }

  // --------------------------------------------------------------- journey
  start(nid) {
    this.nation = NATIONS.find((n) => n.id === nid) ?? NATIONS[0];
    const W = this.world;
    const s = W.nodes[W.procStart];
    this.x = s.x; this.y = s.y; this.gz = W.groundAt(s.x, s.y, 2); this.z = this.gz;
    this.yaw = 0; this.phase = 0; this.time = 0; this.stage = 0;
    this.crumbs = [];
    // player + two attendants carrying the delegation's gifts
    const n = this.nation;
    this.meshes = [personGeo(n.robe, n.head, 0xe2b04a), personGeo(new THREE.Color(n.robe).multiplyScalar(0.8).getHex(), n.head, 0xd9b866), personGeo(new THREE.Color(n.robe).multiplyScalar(0.8).getHex(), n.head, 0xb07a3a)]
      .map((g, i) => { const m = new THREE.Mesh(g, vcMat()); m.castShadow = true; m.scale.setScalar(i ? 1 : 1.12); this.scene.add(m); return m; });
    // gold marker above the player's head, visible from afar
    this.pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshBasicMaterial({ color: 0xffc95a, toneMapped: false }));
    this.scene.add(this.pin);
    this.buildTrail();
    // the King of Kings enthroned at the centre of the Apadana
    this.throne = new THREE.Mesh(throneGeo(), vcMat());
    this.throne.castShadow = true; this.throne.receiveShadow = true;
    this.throne.position.set(THRONE.x, this.throneZ, -THRONE.y);
    this.scene.add(this.throne);
    // beacon over the current goal
    this.beacon = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 46, 16, 1, true).translate(0, 23, 0), new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.75, 40).rotateX(-Math.PI / 2).translate(0, 0.08, 0), new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.beacon.add(beam, ring); this.ring = ring;
    this.scene.add(this.beacon);
    this.placeBeacon();
    // camera: behind the player, looking east up the avenue
    this.saved = { min: this.controls.minDistance, max: this.controls.maxDistance, pan: this.controls.enablePan };
    this.controls.minDistance = 3; this.controls.maxDistance = 45; this.controls.enablePan = false;
    this.controls.autoRotate = false;
    const tg = new THREE.Vector3(this.x, this.z + 1.5, -this.y);
    this.controls.target.copy(tg);
    // portrait phones see less to the sides: start further back
    const back = this.camera.aspect < 1 ? 17 : 11;
    this.camera.position.set(this.x - back, this.z + back * 0.5, -this.y + 1.5);
    this.controls.update();
    this.view = 'walk';
    this.setMin(false);
  }

  // gold markers along the procession route, following the floor like a walker would
  buildTrail() {
    const W = this.world;
    const route = [W.procStart, ...this.pop.route(W.procStart, W.apadanaNode)].map((i) => W.nodes[i]);
    const pts = [];
    let z = this.gz, acc = 0;
    for (let i = 0; i + 1 < route.length; i++) {
      const a = route[i], b = route[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 0; d < L; d += 1) {
        const x = a.x + (b.x - a.x) * (d / L), y = a.y + (b.y - a.y) * (d / L);
        z = W.groundAt(x, y, z + 0.6, 3);
        if (acc++ % 3 === 0 && Math.hypot(x - THRONE.x, y - THRONE.y) > THRONE.r + 2) pts.push({ x, y, z });
      }
    }
    this.throneZ = z;
    this.trail = pts;
    const geo = new THREE.BoxGeometry(0.42, 0.08, 0.42);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc95a, toneMapped: false, transparent: true, opacity: 0.9 });
    this.trailMesh = new THREE.InstancedMesh(geo, mat, pts.length);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.trailMesh);
    this.trailDone = -1;
  }

  placeBeacon() {
    const st = STAGES[this.stage];
    const z = this.world.groundAt(st.x, st.y, (st.zMin ?? 0) + 4, 8);
    this.beacon.position.set(st.x, z, -st.y);
  }

  // can the walker stand at (x, y)? returns the floor height or null
  standAt(x, y) {
    const W = this.world;
    if (x < WORLD.x0 + 2 || x > WORLD.x1 - 2 || y < WORLD.y0 + 2 || y > WORLD.y1 - 2) return null;
    if (W.blocked(x, y)) return null; // columns, trees, water
    if (Math.hypot(x - THRONE.x, y - THRONE.y) < THRONE.r) return null;
    const g = W.groundAt(x, y, this.gz + 0.6, 4);
    if (g - this.gz > 1.05 || this.gz - g > 2.2) return null; // a wall ahead, or a drop off a ledge
    const G = W.builder.G, i = Math.floor(x / 0.5), k = Math.floor(-y / 0.5);
    for (let h = g + 0.25; h < g + 1.9; h += 0.5) if (G.get(i, Math.floor(h / 0.5), k)) return null; // head room
    return g;
  }

  update(dt, time) {
    if (!this.active || this.view === 'choose' || !this.meshes) return;
    // input, relative to the camera's heading
    let f = 0, s = 0;
    const K = this.keys;
    if (K.has('w') || K.has('arrowup')) f += 1;
    if (K.has('s') || K.has('arrowdown')) f -= 1;
    if (K.has('d') || K.has('arrowright')) s += 1;
    if (K.has('a') || K.has('arrowleft')) s -= 1;
    f += this.joy.y; s += this.joy.x;
    const mag = Math.min(1, Math.hypot(f, s));
    let moving = false;
    if (this.view === 'walk' && mag > 0.08) {
      const fw = new THREE.Vector3().subVectors(this.controls.target, this.camera.position).setY(0).normalize();
      const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const m = fw.multiplyScalar(f).add(rt.multiplyScalar(s)).normalize();
      const dx = m.x, dy = -m.z; // site coords
      const v = (K.has('shift') || mag > 0.97 && !K.size ? RUN : WALK) * mag * dt;
      const tryMove = (nx, ny) => { const g = this.standAt(nx, ny); if (g == null) return false; this.x = nx; this.y = ny; this.gz = g; return true; };
      moving = tryMove(this.x + dx * v, this.y + dy * v) || tryMove(this.x + dx * v, this.y) || tryMove(this.x, this.y + dy * v);
      if (moving) {
        const want = Math.atan2(dy, dx);
        let d = ((want - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2;
        this.yaw += d * Math.min(1, dt * 10);
        this.phase += dt * (v / dt) * 2.2;
        const c = this.crumbs, last = c[c.length - 1];
        if (!last || Math.hypot(last.x - this.x, last.y - this.y) > 0.25) { c.push({ x: this.x, y: this.y, z: this.gz, yaw: this.yaw }); if (c.length > 60) c.shift(); }
      }
    }
    if (this.view === 'walk') this.time += dt;
    this.z += (this.gz - this.z) * Math.min(1, dt * 14);
    // place the delegation
    const bob = moving ? Math.abs(Math.sin(this.phase)) * 0.07 : 0;
    const P = this.meshes[0];
    P.position.set(this.x, this.z + bob, -this.y);
    P.rotation.y = this.yaw;
    for (let i = 1; i < 3; i++) {
      const c = this.crumbs[Math.max(0, this.crumbs.length - 1 - i * 7)];
      const m = this.meshes[i];
      if (!c) { m.position.set(this.x - i * 1.6 * Math.cos(this.yaw), this.z, -(this.y - i * 1.6 * Math.sin(this.yaw))); m.rotation.y = this.yaw; continue; }
      m.position.lerp(new THREE.Vector3(c.x, c.z + (moving ? Math.abs(Math.sin(this.phase + i)) * 0.06 : 0), -c.y), Math.min(1, dt * 8));
      m.rotation.y = c.yaw;
    }
    this.pin.position.set(this.x, this.z + 2.6 + Math.sin(time * 3) * 0.12, -this.y);
    this.pin.rotation.y = time * 2;
    // camera follows
    const tg = new THREE.Vector3(this.x, this.z + 1.5, -this.y);
    const delta = tg.clone().sub(this.controls.target);
    this.camera.position.add(delta);
    this.controls.target.copy(tg);
    // trail: hide passed markers, pulse the rest towards the goal
    const tr = this.trail;
    for (let i = this.trailDone + 1; i < Math.min(tr.length, this.trailDone + 30); i++) if (Math.hypot(tr[i].x - this.x, tr[i].y - this.y) < 3.5 && Math.abs(tr[i].z - this.gz) < 2) this.trailDone = i;
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (let i = tr.length - 1; i > this.trailDone; i--) {
      const k = 0.75 + 0.45 * Math.max(0, Math.sin(time * 5 - i * 0.45));
      p.set(tr[i].x, tr[i].z + 0.06, -tr[i].y); sc.set(k, 1, k);
      this.trailMesh.setMatrixAt(n++, mm.compose(p, q, sc));
    }
    this.trailMesh.count = n;
    this.trailMesh.instanceMatrix.needsUpdate = true;
    this.ring.scale.setScalar(1 + 0.12 * Math.sin(time * 4));
    // goals
    if (this.view !== 'walk') return;
    const st = STAGES[this.stage];
    const d = Math.hypot(st.x - this.x, st.y - this.y);
    const dm = Math.max(0, Math.round(d));
    if (this.distEl && dm !== this.lastD) { this.lastD = dm; this.distEl.textContent = t('envoy.dist', { d: dm }); }
    if (!this.minimized && this.minT > 0 && (this.minT -= dt) <= 0) this.setMin(true);
    if (d < st.r && (st.zMin == null || this.gz >= st.zMin)) {
      this.stage++;
      if (this.stage >= STAGES.length) { this.finish(); return; }
      this.placeBeacon();
      this.setMin(false);
      this.ui.classList.remove('flash'); void this.ui.offsetWidth; this.ui.classList.add('flash');
    }
  }

  finish() {
    this.view = 'done';
    this.beacon.visible = false;
    this.yaw = Math.atan2(THRONE.y - this.y, THRONE.x - this.x);
    // frame the king and the envoy
    const c = new THREE.Vector3(THRONE.x, this.throneZ + 1.2, -THRONE.y);
    this.controls.target.copy(c);
    this.camera.position.set(THRONE.x + 5.5, this.throneZ + 3.6, -(THRONE.y + 10.5));
    this.render();
  }

  teardown() {
    for (const o of [...(this.meshes ?? []), this.pin, this.trailMesh, this.throne, this.beacon]) if (o) this.scene.remove(o);
    this.meshes = null;
    if (this.saved) { this.controls.minDistance = this.saved.min; this.controls.maxDistance = this.saved.max; this.controls.enablePan = this.saved.pan; this.saved = null; }
  }

  exit() {
    const was = this.view !== 'choose';
    this.teardown();
    this.active = false; this.view = null;
    this.ui.classList.remove('on'); this.dlg.classList.remove('on');
    document.body.classList.remove('m-envoy');
    this.keys.clear();
    this.onExit(was);
  }
}
