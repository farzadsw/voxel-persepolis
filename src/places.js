// Hover / tap information: names and short histories of the important places, plus the
// people in the streets. Picking marches the view ray through the voxel data (terrain
// heightmap + 0.5 m architecture grid), then asks the planner who owns the hit cell.
import * as THREE from 'three';
import { PLAIN, WORLD, B, inPoly } from './site.js';
import { matClass } from './palette.js';

// names = planner reservation names (the first one is the main footprint for the outline)
// zones = plan rects [x0, y0, x1, y1] for districts the planner does not reserve as one item
export const PLACES = [
  {
    id: 'stair', name: 'Grand Stairway', sub: 'Darius I, c. 515 BC',
    info: 'Twin flights of 111 shallow steps, each barely 10 cm high, double back to climb the 12 m terrace wall. They were gentle enough for courtiers in long robes, and for horses, to ascend with dignity.',
    names: ['Grand Stairway'],
  },
  {
    id: 'gate', name: 'Gate of All Nations', sub: 'Xerxes I, c. 475 BC',
    info: 'Every visitor entered here. Colossal bulls guard the west door and human-headed winged lamassu the east, beneath four 16.5 m columns. Xerxes’ trilingual inscription reads: “By the grace of Ahuramazda I built this Gate of All Lands.”',
    names: ['Gate of All Nations'],
  },
  {
    id: 'army', name: 'Army Street', sub: 'Processional way',
    info: 'A walled road running east from the Gate of All Nations towards the Unfinished Gate and the Hall of 100 Columns, lined by guards on audience days.',
    names: ['Army Street', 'Army Street south wall', 'Army Street north wall'],
  },
  {
    id: 'apadana', name: 'Apadana', sub: 'Audience hall of Darius I, c. 515–465 BC',
    info: 'The great audience hall: 72 columns almost 20 m tall, crowned with double bull and lion capitals, under a roof of Lebanese cedar. Gold and silver foundation tablets lay in its corners. Thousands could gather here before the King of Kings.',
    names: ['Apadana'],
  },
  {
    id: 'apadanaStair', name: 'Apadana Stairways', sub: 'The tribute reliefs',
    info: 'Carved with delegations from 23 subject nations (Medes, Elamites, Lydians, Ionians, Bactrians, Indians, Ethiopians and more) bringing gifts at Nowruz, with ranks of Immortals and the lion attacking the bull.',
    names: ['Apadana north stair', 'Apadana east stair'],
  },
  {
    id: 'unfinished', name: 'Unfinished Gate', sub: 'Late Achaemenid, under construction',
    info: 'A second great gatehouse meant to lead into the court of the Hall of 100 Columns. Its column drums still lay rough-cut in 330 BC, when Alexander arrived and building stopped for ever.',
    names: ['Unfinished Gate'],
  },
  {
    id: 'throne', name: 'Hall of 100 Columns', sub: 'Throne Hall, Xerxes I and Artaxerxes I, c. 470–450 BC',
    info: 'The largest hall on the terrace, 68 m square with ten rows of ten columns. Its doorway reliefs show the king enthroned, carried on the raised hands of the subject peoples. It is thought to have received the army commanders.',
    names: ['Hall of 100 Columns'],
  },
  {
    id: 'tripylon', name: 'Tripylon', sub: 'Council Hall, Xerxes I',
    info: 'A small triple-gated hall at the heart of the terrace that linked the public halls with the private palaces. Its stair reliefs show Persian and Median nobles climbing side by side.',
    names: ['Tripylon', 'Tripylon stair'],
  },
  {
    id: 'tachara', name: 'Tachara', sub: 'Palace of Darius I, c. 515 BC',
    info: 'Darius’ own palace, walled in dark stone polished like a mirror, giving it the later name “Hall of Mirrors”. Its doorways show the king and his attendants. Artaxerxes III added the west stairway.',
    names: ['Tachara', 'Tachara stair'],
  },
  {
    id: 'hadish', name: 'Hadish', sub: 'Palace of Xerxes I',
    info: '“Hadish” means dwelling in Old Persian. Xerxes’ palace stands on the highest part of the terrace, a 36-column hall with porticoes and stairways decorated with servants carrying food and animals for the royal table.',
    names: ['Hadish', 'Hadish stair'],
  },
  {
    id: 'palaceG', name: 'Palace G', sub: 'Attributed to Artaxerxes III',
    info: 'A palace whose remains are mostly lost; fragments of its reliefs were reused in later buildings. It is often credited to Artaxerxes III, the king of this moment.',
    names: ['Palace G'],
  },
  {
    id: 'palaceH', name: 'Palace H', sub: 'Attributed to Artaxerxes I',
    info: 'A palace in the south-west corner of the terrace, rebuilt more than once. Its stair reliefs were later moved and reused.',
    names: ['Palace H'],
  },
  {
    id: 'palaceD', name: 'Palace D', sub: 'Southern residence',
    info: 'A smaller columned residence between the Hadish and the Harem, known only from its foundations.',
    names: ['Palace D'],
  },
  {
    id: 'harem', name: 'Harem of Xerxes', sub: 'Residential wing',
    info: 'An L-shaped block of small columned apartments south of the Hadish, traditionally called the harem, probably the private quarters of the royal household. Part of it was rebuilt in the 1930s as the site museum.',
    names: ['Harem', 'Stair to Harem'],
  },
  {
    id: 'treasury', name: 'Treasury', sub: 'Darius I, enlarged by Xerxes',
    info: 'A maze of thick-walled halls and courts, its roofs carried on hundreds of plastered wooden columns. It held two centuries of tribute: Plutarch says Alexander needed 10,000 mules and 5,000 camels to carry it away.',
    names: ['Treasury', 'Stair to Treasury'],
  },
  {
    id: 'tombN', name: 'Tomb of Artaxerxes II', sub: 'Rock-cut tomb, c. 358 BC',
    info: 'Cut into the Kuh-e Rahmat above the terrace in the cross-shaped style of Darius at Naqsh-e Rostam. Above the door the king stands before a fire altar on a throne carried by the nations, beneath the winged disc.',
    names: ['Tomb of Artaxerxes II'], z: 'tomb',
  },
  {
    id: 'tombS', name: 'Tomb of Artaxerxes III', sub: 'Rock-cut tomb, prepared for the reigning king',
    info: 'The southern tomb, carved for Artaxerxes III (reigned 358–338 BC). Inside the facade, a corridor leads to burial chambers cut deep into the rock.',
    names: ['Tomb of Artaxerxes III'], z: 'tomb',
  },
  {
    id: 'fort', name: 'Fortification Wall', sub: 'Mudbrick curtain wall',
    info: 'A towered mudbrick rampart guarded the terrace where it meets the mountain. Diodorus describes a triple wall with brass gates around the royal citadel.',
    names: ['Fortification'], outline: false,
  },
  {
    id: 'garrison', name: 'Garrison Quarters', sub: 'Barracks of the guard',
    info: 'Mudbrick barracks and yards behind the wall for the troops who guarded the terrace, among them the Immortals of the king’s bodyguard.',
    names: ['Garrison barracks'],
  },
  {
    id: 'avenue', name: 'Ceremonial Avenue', sub: 'Approach from the plain',
    info: 'A broad avenue lined with cypresses leading across the Marvdasht plain to the foot of the Grand Stairway, the route of envoys and royal processions.',
    names: ['Ceremonial avenue', 'Stair forecourt'],
  },
  {
    id: 'garden', name: 'Pairidaeza', sub: 'Royal paradise garden',
    info: 'A walled garden quartered by water channels into four beds (the chahar bagh), planted with cypress, pomegranate and fig. The Old Persian word pairidaeza, “walled around”, is the root of our word paradise.',
    names: ['Chahar Bagh', 'Garden path', 'Garden feeder', 'Garden pavilion'], zones: [PLAIN.gardenN, PLAIN.gardenS],
  },
  {
    id: 'canal', name: 'Royal Canal', sub: 'Irrigation of the plain',
    info: 'Channels led water from the river Pulvar across the Marvdasht plain. Underground qanats and canals made this dry plain one of the empire’s richest farmlands.',
    names: ['Royal canal'],
  },
  {
    id: 'market', name: 'Bazaar', sub: 'Market of the lower town',
    info: 'Stalls of cloth, pottery, grain and metalwork around a fountain square. Payment here was still mostly in silver by weight and in kind, though Darius had introduced the gold daric.',
    names: ['Market stall', 'Market aisle', 'Market fountain square'], zones: [PLAIN.market],
  },
  {
    id: 'admin', name: 'Administrative Quarter', sub: 'Offices and storerooms',
    info: 'Mudbrick offices of the royal economy. Scribes recorded rations of barley, wine and beer for workers and travellers on clay tablets in Elamite: more than 30,000 of the Persepolis Fortification Tablets survive.',
    names: ['Mudbrick office', 'Admin street', 'Admin lane'], zones: [PLAIN.admin],
  },
  {
    id: 'royalTent', name: 'Royal Pavilion', sub: 'The king’s tent',
    info: 'When the court travelled between Susa, Ecbatana, Babylon and Pārsa it lived in tents. The royal pavilion, hung with embroidered cloth, stands among the tents of the nobles.',
    names: ['Royal pavilion'],
  },
  {
    id: 'camp', name: 'Encampment', sub: 'Court and army on the plain',
    info: 'Tents of nobles and soldiers with horse lines. At the great festivals the plain below the terrace filled with the retinues of satraps and envoys from across the empire.',
    names: ['Noble pavilion', 'Tent', 'Horse lines'], zones: [PLAIN.camp],
  },
];
const TERRACE = {
  id: 'terrace', name: 'The Great Terrace', sub: 'Takht-e Jamshid, begun by Darius I c. 518 BC',
  info: 'A 125,000 m² platform, partly cut from the mountain and partly built of huge limestone blocks held by iron clamps, rising 8–14 m above the plain. Its drains were cut before any palace was built.',
};
const MOUNTAIN = {
  id: 'mountain', name: 'Kuh-e Rahmat', sub: 'The Mountain of Mercy',
  info: 'The limestone range that backs the terrace. Its rock was quarried for the palaces, and the later kings had their tombs cut into its face.',
};
const PLAINP = {
  id: 'plain', name: 'Marvdasht Plain', sub: 'The fertile plain of Pārsa',
  info: 'Wheat and barley fields, orchards and villages fed by canals. The Persians’ homeland province, Pārsa, gave its name to Persia.',
};
const ROLE_INFO = {
  guard: ['Immortal', 'Royal guard', 'One of the 10,000 “Immortals”, whose ranks were always kept full. The thousand of the king’s own bodyguard carried spears with golden pomegranates.'],
  proc: ['Tribute delegation', 'Envoys bound for the Apadana', 'A delegation climbing to the Apadana with gifts for the king, led by a Persian usher, as carved on the stairway reliefs.'],
  envoy: ['Foreign envoy', 'Visitor from a far satrapy', 'Ambassadors and delegates came from Egypt to India for audiences and the New Year festival.'],
  noble: ['Persian noble', 'Courtier', 'Officials of the court in fine dyed robes: royal purple, crimson and lapis blue.'],
  scribe: ['Scribe', 'Royal administration', 'Scribes kept the accounts of the palace economy on clay tablets in Elamite and on parchment in Aramaic.'],
  citizen: ['Townsperson', 'Worker, craftsman or trader', 'Builders, stonemasons and traders, men and women, many from distant provinces, were paid in rations recorded on the Fortification Tablets.'],
};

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

  pick(px, py) {
    const h = this.march(px, py);
    const a = this.person(px, py, h?.t);
    if (a) {
      const [name, sub, info] = ROLE_INFO[a.proc ? 'proc' : a.role] ?? ROLE_INFO.citizen;
      return { key: 'agent' + a.slot, name, sub, info, agent: a };
    }
    if (!h) return null;
    const { p, rect } = this.lookup(h);
    return { key: p.id + (rect ? rect.join(',') : ''), name: p.name, sub: p.sub, info: p.info, p, rect };
  }

  show(px, py, touch) {
    const r = this.pick(px, py);
    if (!r) { this.hide(); return false; }
    if (!this.cur || this.cur.key !== r.key) {
      this.card.querySelector('h3').textContent = r.name;
      this.card.querySelector('.sub').textContent = r.sub;
      this.card.querySelector('.info').textContent = r.info;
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
    this.card.classList.add('on');
    this.place(px, py);
    return true;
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
