// Hover / tap information: names and short histories of the important places, plus the
// people in the streets. Picking marches the view ray through the voxel data (terrain
// heightmap + 0.5 m architecture grid), then asks the planner who owns the hit cell.
import * as THREE from 'three';
import { PLAIN, WORLD, B, inPoly } from './site.js';
import { matClass } from './palette.js';
import { t } from './i18n.js';

// names = planner reservation names (the first one is the main footprint for the outline)
// zones = plan rects [x0, y0, x1, y1] for districts the planner does not reserve as one item
export const PLACES = [
  { id: 'stair', names: ['Grand Stairway'] },
  { id: 'gate', names: ['Gate of All Nations'] },
  { id: 'army', names: ['Army Street', 'Army Street south wall', 'Army Street north wall'] },
  { id: 'apadana', names: ['Apadana'] },
  { id: 'apadanaStair', names: ['Apadana north stair', 'Apadana east stair'] },
  { id: 'unfinished', names: ['Unfinished Gate'] },
  { id: 'throne', names: ['Hall of 100 Columns'] },
  { id: 'tripylon', names: ['Tripylon', 'Tripylon stair'] },
  { id: 'tachara', names: ['Tachara', 'Tachara stair'] },
  { id: 'hadish', names: ['Hadish', 'Hadish stair'] },
  { id: 'palaceG', names: ['Palace G'] },
  { id: 'palaceH', names: ['Palace H'] },
  { id: 'palaceD', names: ['Palace D'] },
  { id: 'harem', names: ['Harem', 'Stair to Harem'] },
  { id: 'treasury', names: ['Treasury', 'Stair to Treasury'] },
  { id: 'tombN', names: ['Tomb of Artaxerxes II'], z: 'tomb' },
  { id: 'tombS', names: ['Tomb of Artaxerxes III'], z: 'tomb' },
  { id: 'fort', names: ['Fortification'], outline: false },
  { id: 'garrison', names: ['Garrison barracks'] },
  { id: 'avenue', names: ['Ceremonial avenue', 'Stair forecourt'] },
  { id: 'garden', names: ['Chahar Bagh', 'Garden path', 'Garden feeder', 'Garden pavilion'], zones: [PLAIN.gardenN, PLAIN.gardenS] },
  { id: 'canal', names: ['Royal canal'] },
  { id: 'market', names: ['Market stall', 'Market aisle', 'Market fountain square'], zones: [PLAIN.market] },
  { id: 'admin', names: ['Mudbrick office', 'Admin street', 'Admin lane'], zones: [PLAIN.admin] },
  { id: 'royalTent', names: ['Royal pavilion'] },
  { id: 'camp', names: ['Noble pavilion', 'Tent', 'Horse lines'], zones: [PLAIN.camp] },
];
// text for every place lives in i18n.js as 'place.<id>' = [name, subtitle, info]
const TERRACE = { id: 'terrace' }, MOUNTAIN = { id: 'mountain' }, PLAINP = { id: 'plain' };
export const placeText = (id) => t('place.' + id);
const ROLE_KEYS = new Set(['guard', 'envoy', 'noble', 'scribe', 'citizen']);

const byName = new Map();
for (const p of PLACES) for (const n of p.names) byName.set(n, p);
const inRect = (r, x, y) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];

export class PlacePicker {
  constructor({ world, camera, scene, dom, getRoofs, getPeople }) {
    Object.assign(this, { world, camera, scene, dom, getRoofs, getPeople });
    this.ray = new THREE.Raycaster();
    this.boxCache = new Map();
    this.card = document.getElementById('place');
    this.cur = null;
    // outline: 12 gold beams along the box edges (thickness follows the camera distance, so
    // they read at any zoom; 1 px GL lines vanish) + a light tint of the volume
    const beams = [];
    for (const [ax, a, b] of [['x', 0, 0], ['x', 1, 0], ['x', 0, 1], ['x', 1, 1], ['y', 0, 0], ['y', 1, 0], ['y', 0, 1], ['y', 1, 1], ['z', 0, 0], ['z', 1, 0], ['z', 0, 1], ['z', 1, 1]]) beams.push({ ax, a: a - 0.5, b: b - 0.5 });
    this.beams = beams;
    this.outline = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.9, depthTest: false, fog: false, toneMapped: false }), 12);
    this.outline.frustumCulled = false;
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.16, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.outline.renderOrder = 10; this.fill.renderOrder = 9;
    this.group = new THREE.Group(); this.group.add(this.outline, this.fill); this.group.visible = false;
    scene.add(this.group);
    this.box = null;
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.card.querySelector('.x')?.addEventListener('click', () => this.hide());
  }

  // first solid voxel along the ray through screen point (px, py); returns site coords + distance
  march(px, py) {
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const { terrain, builder: b } = this.world;
    const roofs = this.getRoofs();
    let t = 0;
    const CEIL = 230;
    if (o.y > CEIL) { if (d.y >= 0) return null; t = (o.y - CEIL) / -d.y; }
    for (; t < 3200; ) {
      const X = o.x + d.x * t, Z = o.y + d.y * t, Y = -(o.z + d.z * t);
      if (Z > CEIL && d.y > 0) return null;
      const inside = X >= WORLD.x0 && X < WORLD.x1 && Y >= WORLD.y0 && Y < WORLD.y1;
      if (inside) {
        if (Z < terrain.height(X, Y)) return { x: X, y: Y, z: Z, t };
        const i = Math.floor(X / 0.5), j = Math.floor(Z / 0.5), k = Math.floor(-Y / 0.5);
        if (j >= 0 && (b.G.get(i, j, k) || (roofs && b.R.get(i, j, k)))) return { x: X, y: Y, z: Z, t };
        t += 0.45;
      } else {
        if (Z < 0 || Z < terrain.mountainH(X, Y)) return { x: X, y: Y, z: Z, t, out: true };
        t += 3;
      }
    }
    return null;
  }

  lookup(h) {
    const { planner, terrain } = this.world;
    const own = h.out ? null : planner.ownerAt(h.x, h.y);
    let p = own && byName.get(own.name);
    let rect = null;
    if (p) {
      rect = p.zones?.find((z) => inRect(z, h.x, h.y));
      if (!rect) {
        const main = planner.items.filter((it) => it.name === p.names[0]);
        rect = (own.name === p.names[0] ? own.rect : null) ?? main.find((it) => inRect(it.rect, h.x, h.y))?.rect ?? main[0]?.rect ?? own.rect;
      }
    } else if (!h.out) {
      p = PLACES.find((q) => q.zones?.some((z) => inRect(z, h.x, h.y)));
      if (p) rect = p.zones.find((z) => inRect(z, h.x, h.y));
    }
    if (!p) {
      if (h.x > terrain.mountainFoot(h.y) - 8 && h.z > 13) p = MOUNTAIN;
      else if (!h.out && inPoly(h.x, h.y)) p = TERRACE;
      else p = PLAINP;
    }
    if (p.outline === false) rect = null;
    return { p, rect };
  }

  // vertical extent of a footprint: lowest ground .. highest voxel (cached)
  extent(p, rect) {
    const key = rect.join(',');
    if (this.boxCache.has(key)) return this.boxCache.get(key);
    const { terrain, builder: b } = this.world;
    let lo = Infinity, hi = -Infinity;
    if (p.z === 'tomb') {
      const tb = p.id === 'tombN' ? B.tombN : B.tombS;
      const L = terrain.tombLedge[`${tb.x},${tb.y}`] ?? 30;
      lo = L; hi = L + 28;
    } else {
      const st = Math.max(1.5, Math.max(rect[2] - rect[0], rect[3] - rect[1]) / 48);
      for (let y = rect[1] + st / 2; y < rect[3]; y += st) for (let x = rect[0] + st / 2; x < rect[2]; x += st) {
        const g = terrain.height(x, y);
        lo = Math.min(lo, g);
        const i = Math.floor(x / 0.5), k = Math.floor(-y / 0.5);
        let top = g;
        for (let j = 130; j >= 0; j--) if (b.G.get(i, j, k) && matClass(b.G.get(i, j, k)) !== 2 || b.R.get(i, j, k)) { top = (j + 1) * 0.5; break; }
        hi = Math.max(hi, top);
      }
      hi = Math.min(Math.max(hi, lo + 2.5), lo + 45);
    }
    const e = [lo - 0.2, hi + 0.6];
    this.boxCache.set(key, e);
    return e;
  }

  // people: nearest active agent to the pointer on screen, if it is in front of the hit voxel
  person(px, py, hitT) {
    const pop = this.getPeople();
    if (!pop) return null;
    const r = this.dom.getBoundingClientRect();
    const v = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const a of pop.agents) {
      if (!a.active) continue;
      v.set(a.x, a.z + 1.1, -a.y);
      const dist = v.distanceTo(this.camera.position);
      if (dist > 260 || (hitT != null && dist > hitT + 2)) continue;
      v.project(this.camera);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * r.width + r.left, sy = (-v.y * 0.5 + 0.5) * r.height + r.top;
      const d2 = (sx - px) ** 2 + (sy - py) ** 2;
      // the hit radius grows as people get closer (a person is ~2 m tall on screen)
      const rad = Math.max(9, Math.min(40, 900 / dist));
      if (d2 < rad * rad && d2 < bd) { bd = d2; best = a; }
    }
    return best;
  }

  pick(px, py, { people = true } = {}) {
    const h = this.march(px, py);
    const a = people && this.person(px, py, h?.t);
    if (a) return { key: 'agent' + a.slot, text: () => t('role.' + (a.proc ? 'proc' : ROLE_KEYS.has(a.role) ? a.role : 'citizen')), agent: a };
    if (!h) return null;
    const { p, rect } = this.lookup(h);
    return { key: p.id + (rect ? rect.join(',') : ''), text: () => placeText(p.id), p, rect };
  }

  // card = false: outline only (the quiz must not give the name away)
  show(px, py, touch, { card = true, people = true } = {}) {
    const r = this.pick(px, py, { people });
    if (!r) { this.hide(); return false; }
    this.display(r, px, py, touch, card);
    return true;
  }

  // the place with this id: its main footprint
  rectFor(id) {
    const p = PLACES.find((q) => q.id === id);
    if (!p) return null;
    if (p.zones) return { p, rect: p.zones[0] };
    const it = this.world.planner.items.find((i) => i.name === p.names[0]);
    return it ? { p, rect: it.rect } : null;
  }
  // outline a place by id and pin its card at a screen point (quiz reveal)
  showPlace(id, px, py) {
    const f = this.rectFor(id);
    if (!f) return null;
    this.display({ key: id + f.rect.join(','), text: () => placeText(id), p: f.p, rect: f.rect }, px, py, true, true);
    return f;
  }

  // re-render the open card in the current language
  refresh() { if (this.cur) this.fillCard(this.cur); }
  fillCard(r) {
    const [name, sub, info] = r.text();
    this.card.querySelector('h3').textContent = name;
    this.card.querySelector('.sub').textContent = sub;
    this.card.querySelector('.info').textContent = info;
  }

  display(r, px, py, touch, card) {
    if (!this.cur || this.cur.key !== r.key) {
      this.fillCard(r);
      this.group.visible = !!r.rect;
      if (r.rect) {
        const [lo, hi] = this.extent(r.p, r.rect);
        const [x0, y0, x1, y1] = r.rect;
        this.box = { c: new THREE.Vector3((x0 + x1) / 2, (lo + hi) / 2, -(y0 + y1) / 2), s: new THREE.Vector3(x1 - x0 + 1, hi - lo, y1 - y0 + 1) };
        this.fill.position.copy(this.box.c); this.fill.scale.copy(this.box.s);
        this.update();
      }
    }
    this.cur = r;
    this.card.classList.toggle('touch', !!touch);
    this.card.classList.toggle('on', card);
    if (card) this.place(px, py);
  }

  place(px, py) {
    const c = this.card, W = window.innerWidth, H = window.innerHeight;
    const w = c.offsetWidth, h = c.offsetHeight;
    let x = px + 18, y = py + 18;
    if (x + w > W - 12) x = px - w - 18;
    if (y + h > H - 12) y = py - h - 18;
    c.style.left = `${Math.max(12, Math.min(W - w - 12, x))}px`;
    c.style.top = `${Math.max(12, Math.min(H - h - 12, y))}px`;
  }

  // per frame while visible: re-thicken the beams for the current camera distance
  update() {
    if (!this.group.visible || !this.box) return;
    const { c, s } = this.box;
    const w = THREE.MathUtils.clamp(this.camera.position.distanceTo(c) * 0.0022, 0.12, 2.2);
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.beams.forEach(({ ax, a, b }, i) => {
      if (ax === 'x') { p.set(c.x, c.y + a * s.y, c.z + b * s.z); sc.set(s.x + w, w, w); }
      else if (ax === 'y') { p.set(c.x + a * s.x, c.y, c.z + b * s.z); sc.set(w, s.y + w, w); }
      else { p.set(c.x + a * s.x, c.y + b * s.y, c.z); sc.set(w, w, s.z + w); }
      this.outline.setMatrixAt(i, m.compose(p, q, sc));
    });
    this.outline.instanceMatrix.needsUpdate = true;
  }

  hide() { this.cur = null; this.card.classList.remove('on'); this.group.visible = false; }
}
