import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { gridToMeshes, makeVoxelMaterials, sharedUniforms } from './voxel.js';
import { PAL, matClass } from './palette.js';
import { Planner } from './planner.js';
import { Terrain } from './terrain.js';
import { Builder } from './builder.js';
import { buildTerrace } from './terrace.js';
import { buildLowerCity, scatterNature } from './lowercity.js';
import * as M from './models.js';
import { Population } from './population.js';
import { Life } from './life.js';
import { PlacePicker } from './places.js';
import { t, setLang, onLang } from './i18n.js';
import { Envoy } from './envoy.js';
import { Quiz } from './quiz.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const tick = () => new Promise((r) => setTimeout(r, 0));
async function step(label, pct, fn) {
  $('load-label').textContent = t('load.' + label);
  $('load-bar').style.width = `${pct}%`;
  await tick(); await tick();
  const t0 = performance.now();
  const r = await fn();
  console.log(`[gen] ${label}: ${(performance.now() - t0).toFixed(0)} ms`);
  return r;
}

// ---------------------------------------------------------------- renderer & scene
// Quality tier. Phones get less GPU memory per page than a desktop: 'low' halves the shadow
// map, skips bloom and renders at a lower pixel ratio; see TIERS. ?q= overrides.
const coarse = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
// The loading screen asks (Normal = 'high', Light = 'low'); ?q= or a test run (?shot) skips the question.
// phones are recommended Low: mid-range phone GPUs (e.g. PowerVR) drop the context with shadows on
const Q_AUTO = coarse ? 'low' : 'high';
// old links: ?q=min was the shadowless tier (now low)
const Q_ALIAS = { min: 'low' };
const Q_PARAM = (() => { const q = Q_ALIAS[params.get('q')] ?? params.get('q'); return ['high', 'medium', 'low'].includes(q) ? q : null; })();
let Q = Q_PARAM ?? Q_AUTO;
// high = full; medium = smaller shadow map, no bloom, lower pixel ratio; low = no shadows,
// pixel ratio 1, and lighter geometry (coarser columns and distant hills, fewer trees/scrub).
// The shadow pass draws the scene twice, so dropping it halves the GPU work per frame.
const TIERS = {
  high: { dpr: 2, shadow: 4096, shadows: true, bloom: true, people: 330, lod: 1 },
  medium: { dpr: 1.5, shadow: 2048, shadows: true, bloom: false, people: 240, lod: 1 },
  low: { dpr: 1, shadow: 1024, shadows: false, bloom: false, people: 160, lod: 2 },
};
let QS = TIERS[Q];
// antialias stays off: everything is drawn through the composer's render targets, which have
// no MSAA, so a multisampled canvas would only cost (phone) memory
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, QS.dpr));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = QS.shadows;
renderer.info.autoReset = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
renderer.domElement.addEventListener('webglcontextlost', () => {
  console.warn(`[gl] context lost at ${performance.now().toFixed(0)} ms`);
  // headless test browsers drop the context once during start-up and recover; a real device
  // that loses it after the scene is up has run out of GPU memory: offer a lighter tier
  if (!window.__ready) return;
  lostAt = performance.now();
  setTimeout(() => { if (lostAt) showLost(); }, 2500);
  diag('lost');
});
let lostAt = 0;
function gpuName() { try { const g = renderer.getContext(), d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } }
const gpu = gpuName();
// tiny anonymous error report: a request for /diag?... is all it is (a 404 that lands in the
// server's access log), so device problems can be diagnosed without any tracking script
function diag(ev) {
  try {
    const q = new URLSearchParams({ ev, q: Q, gpu, dpr: String(window.devicePixelRatio), w: String(innerWidth), h: String(innerHeight), t: String(Math.round(performance.now())) });
    fetch('./diag?' + q, { method: 'GET', keepalive: true, cache: 'no-store' }).catch(() => {});
  } catch { /* offline */ }
}
function showLost() {
  const next = Q === 'high' ? 'medium' : 'low';
  const el = document.getElementById('lost');
  el.querySelector('p').textContent = t(Q === 'low' ? 'lost.textMin' : 'lost.text');
  const btn = el.querySelector('button');
  btn.textContent = t('lost.reload');
  btn.onclick = () => { const u = new URL(location.href); u.searchParams.set('q', next); location.href = u; };
  btn.style.display = Q === 'low' ? 'none' : '';
  el.classList.add('on');
}
renderer.domElement.addEventListener('webglcontextrestored', () => {
  lostAt = 0;
  document.getElementById('lost')?.classList.remove('on');
  console.warn(`[gl] context restored at ${performance.now().toFixed(0)} ms`);
  // PMREM render targets do not survive a context loss: rebuild the sky environments
  if (envs.midday) { envs.midday = makeEnv(MODES.midday); envs.sunset = makeEnv(MODES.sunset); scene.environment = envs[tod.cur]; }
});

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 6000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 12;
controls.maxDistance = 1400;
controls.screenSpacePanning = false;
controls.zoomSpeed = 1.2;

const sky = new Sky();
sky.scale.setScalar(5000);
scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = QS.shadows;
sun.shadow.mapSize.set(QS.shadow, QS.shadow);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.35;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd4f0, 0xc9a877, 1);
scene.add(hemi);
scene.fog = new THREE.FogExp2(0xd8d2c4, 0.0009);
const farGround = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb39565 }));
farGround.position.y = -1.5;
scene.add(farGround);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.3, 0.5, 0.92);
composer.addPass(bloom);
// apply a quality tier; called once the visitor has chosen, before anything is drawn
function applyQuality(q) {
  Q = q; QS = TIERS[q];
  const dpr = Math.min(window.devicePixelRatio, QS.dpr);
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  renderer.shadowMap.enabled = QS.shadows;
  sun.castShadow = QS.shadows;
  sun.shadow.mapSize.set(QS.shadow, QS.shadow);
  bloom.enabled = QS.bloom;
}
applyQuality(Q);
// loading screen: language + quality choice; resolves with the chosen tier
function chooseQuality() {
  if (Q_PARAM || params.has('shot')) return Promise.resolve(Q);
  const box = document.getElementById('qual');
  let last = null;
  try { last = localStorage.getItem('persepolis.quality'); } catch { /* storage blocked */ }
  box.querySelector(`[data-q="${Q_AUTO}"]`).classList.add('rec');
  document.getElementById('loader').classList.add('asking');
  const focus = box.querySelector(`[data-q="${TIERS[last] ? last : Q_AUTO}"]`);
  focus.focus({ preventScroll: true });
  return new Promise((res) => box.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem('persepolis.quality', b.dataset.q); } catch { /* storage blocked */ }
    document.getElementById('loader').classList.remove('asking');
    res(b.dataset.q);
  })));
}
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- time of day
const MODES = {
  midday: {
    el: 62, az: 200, sun: 0xfff0d8, sunI: 3.4, sky: 0xc4d8f2, ground: 0xcfae7c, hemiI: 1.15, fog: 0xd9d3c6, fogD: 0.00078,
    turb: 3.2, ray: 1.1, mie: 0.004, g: 0.8, exp: 0.6, bloom: 0.22, fire: 0, label: 'Golden midday',
  },
  sunset: {
    el: 7, az: 286, sun: 0xffa45e, sunI: 3.6, sky: 0x8a86b0, ground: 0x7a5238, hemiI: 0.55, fog: 0xc79c82, fogD: 0.00062,
    turb: 5.5, ray: 2.2, mie: 0.006, g: 0.88, exp: 0.66, bloom: 0.7, fire: 1, label: 'Persian sunset',
  },
};
const pmrem = new THREE.PMREMGenerator(renderer);
const envs = {};
function makeEnv(mode) {
  const s = new THREE.Scene();
  const sk = new Sky(); sk.scale.setScalar(900); s.add(sk);
  applySky(sk, mode, 1);
  const rt = pmrem.fromScene(s, 0, 1, 2000);
  return rt.texture;
}
function sunDir(el, az) {
  const e = THREE.MathUtils.degToRad(el), a = THREE.MathUtils.degToRad(az);
  // az measured from site north clockwise; three: north = -Z, east = +X
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
function applySky(sk, m) {
  const u = sk.material.uniforms;
  u.turbidity.value = m.turb; u.rayleigh.value = m.ray; u.mieCoefficient.value = m.mie; u.mieDirectionalG.value = m.g;
  u.sunPosition.value.copy(sunDir(m.el, m.az));
}
const lerpC = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
let tod = { from: MODES.midday, to: MODES.midday, k: 1, cur: 'midday' };
function blendMode(a, b, t) {
  const o = {};
  for (const key of Object.keys(a)) {
    if (['sun', 'sky', 'ground', 'fog'].includes(key)) o[key] = lerpC(a[key], b[key], t);
    else if (typeof a[key] === 'number') o[key] = a[key] + (b[key] - a[key]) * t;
    else o[key] = t < 0.5 ? a[key] : b[key];
  }
  return o;
}
let life = null;
function applyMode(m) {
  applySky(sky, m);
  sun.color.copy(m.sun); sun.intensity = m.sunI;
  hemi.color.copy(m.sky); hemi.groundColor.copy(m.ground); hemi.intensity = m.hemiI;
  scene.fog.color.copy(m.fog); scene.fog.density = m.fogD;
  renderer.toneMappingExposure = m.exp;
  bloom.strength = m.bloom;
  if (life) life.sunset = m.fire;
  sunVec.copy(sunDir(m.el, m.az));
}
const sunVec = new THREE.Vector3();
function setMode(name, instant = false) {
  const cur = blendMode(tod.from, tod.to, ease(tod.k));
  tod = { from: cur, to: MODES[name], k: instant ? 1 : 0, cur: name };
  toast(t('tod.' + name));
  $('tod').textContent = t('tod.' + name);
}
const ease = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------- camera presets
const HOME = { target: new THREE.Vector3(-128, 15, -70), pos: new THREE.Vector3(-385, 175, 95) };
const FLY = { target: new THREE.Vector3(-60, 14, -40), dist: 560, height: 260 };
let camTween = null, flyover = false;
function tweenCamera(pos, target, dur = 1.6) {
  camTween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), k: 0, dur };
}
const VIEWS = {
  home: () => [HOME.pos, HOME.target],
  gate: () => [new THREE.Vector3(-245, 48, -150), new THREE.Vector3(-160, 16, -184)],
  stair: () => [new THREE.Vector3(-232, 22, -200), new THREE.Vector3(-188, 8, -184)],
  apadana: () => [new THREE.Vector3(-60, 70, -150), new THREE.Vector3(-130, 22, -60)],
  inside: () => [new THREE.Vector3(-118, 24, -70), new THREE.Vector3(-138, 22, -50)],
  throne: () => [new THREE.Vector3(70, 80, -150), new THREE.Vector3(14, 14, -30)],
  south: () => [new THREE.Vector3(-260, 90, 140), new THREE.Vector3(-120, 18, 60)],
  plain: () => [new THREE.Vector3(-470, 70, -100), new THREE.Vector3(-350, 0, -190)],
  market: () => [new THREE.Vector3(-300, 40, -100), new THREE.Vector3(-266, 0, -135)],
  tombs: () => { const L = world.terrain?.tombLedge?.['196,78'] ?? 50; return [new THREE.Vector3(150, L + 18, -96), new THREE.Vector3(196, L + 13, -78)]; },
  garrison: () => [new THREE.Vector3(10, 70, -260), new THREE.Vector3(80, 12, -160)],
  top: () => [new THREE.Vector3(-90, 820, -40), new THREE.Vector3(-90, 0, -41)],
  camp: () => [new THREE.Vector3(-330, 60, 60), new THREE.Vector3(-400, 0, 20)],
};

// ---------------------------------------------------------------- HUD
let toastT = 0;
function toast(msg) { const e = $('toast'); e.textContent = msg; e.classList.add('on'); toastT = 2.2; }

// ---------------------------------------------------------------- world generation
const world = {};
let pop = null, roofMeshes = [];
const enclosedMeshes = [];
async function generate() {
  const planner = new Planner();
  const terrain = new Terrain();
  await step('terrain', 5, () => terrain.compute());
  const b = new Builder(terrain, planner);
  await step('terrace', 18, () => buildTerrace(b));
  await step('city', 32, () => buildLowerCity(b));
  await step('plants', 40, () => scatterNature(b));
  await step('stones', 46, () => {
    terrain.build();
    for (const [x0, y0, x1, y1, z0, z1] of b.terrainCarves ?? [])
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) for (let y = Math.floor(y0); y < Math.ceil(y1); y++)
        for (let z = Math.floor(z0); z < Math.ceil(z1); z++) terrain.grid.set(x, z, -y - 1, 0);
    terrain.buildOuter(undefined, QS.lod > 1 ? 8 : 4);
  });

  Object.assign(world, {
    nodes: b.nodes, edges: b.edges, guards: b.guards, braziers: b.braziers, banners: b.banners, lights: b.lights,
    stairNodes: b.stairNodes, apadanaNode: b.apadanaNode, procStart: b.procStart, chariotRoutes: b.chariotRoutes,
    groundAt(x, y, zHint, depth = 5) {
      const th = terrain.height(x, y);
      const i = Math.floor(x / 0.5), k = Math.floor(-y / 0.5);
      const jTop = Math.floor((zHint + 1.6) / 0.5), jBot = Math.floor((zHint - depth) / 0.5);
      for (let j = jTop; j >= jBot; j--) {
        if ((j + 1) * 0.5 <= th) return th;
        const v = b.G.get(i, j, k);
        if (v && matClass(v) !== 2) return (j + 1) * 0.5;
      }
      return th;
    },
  });

  let tris = 0;
  const matsT = makeVoxelMaterials(1, { edge: 0.1, jitter: 0.09, gridUnits: true });
  const matsB = makeVoxelMaterials(0.5, { edge: 0.12, jitter: 0.12, gridUnits: true });
  await step('meshT', 55, () => {
    const r = gridToMeshes(terrain.grid, matsT, { skipDown: true, region: 4 });
    r.meshes.forEach((m) => {
      const bb = m.geometry.boundingBox;
      m.castShadow = bb.max.x > -215 && bb.min.x < 170 && bb.max.y > 3;
      scene.add(m);
    });
    tris += r.tris;
    console.log('[mesh] terrain tris', r.tris, 'meshes', r.meshes.length);
    const o = gridToMeshes(terrain.outer, makeVoxelMaterials(4, { edge: 0.06, jitter: 0.1, gridUnits: true }), { skipDown: true, region: 2, castShadow: false });
    o.meshes.forEach((m) => scene.add(m)); tris += o.tris;
    console.log('[mesh] outer tris', o.tris);
  });
  await step('meshB', 70, () => {
    const r = gridToMeshes(b.G, matsB, { region: 4 });
    r.meshes.forEach((m) => scene.add(m)); tris += r.tris;
    const rr = gridToMeshes(b.R, matsB, { region: 4, skipDown: false });
    rr.meshes.forEach((m) => scene.add(m)); tris += rr.tris; roofMeshes = rr.meshes;
    console.log('[mesh] arch tris', r.tris, 'meshes', r.meshes.length, 'roof tris', rr.tris);
  });
  await step('inst', 82, () => { tris += buildInstances(b); });
  // cells blocked by columns and trees (agents never stop to chat inside them)
  const blockedCells = new Set();
  for (const [name, list] of b.inst) {
    const rad = name.startsWith('col') ? 1.6 : /^(cypress|pom|fig)/.test(name) ? 1.4 : 0;
    if (!rad) continue;
    for (const [x, y] of list) for (let dx = -rad; dx <= rad; dx += 0.5) for (let dy = -rad; dy <= rad; dy += 0.5) blockedCells.add(`${Math.floor(x + dx)},${Math.floor(y + dy)}`);
  }
  world.blocked = (x, y) => blockedCells.has(`${Math.floor(x)},${Math.floor(y)}`) || planner.kindAt(x, y) === 3;
  await step('people', 92, () => {
    pop = new Population(world, { count: Number(params.get('people') ?? QS.people) });
    scene.add(pop.mesh);
    life = new Life(world, scene);
  });
  await step('light', 97, () => {
    envs.midday = makeEnv(MODES.midday);
    envs.sunset = makeEnv(MODES.sunset);
    scene.environment = envs.midday;
  });

  const rep = planner.report();
  const rej = {};
  for (const r of planner.rejected) rej[r.name] = (rej[r.name] ?? 0) + 1;
  console.log('[planner] placed', rep.placed, 'rejected', JSON.stringify(rej));
  world.stats = { tris, voxels: countVoxels(terrain.grid) + countVoxels(b.G) + countVoxels(b.R), planner: rep, instances: [...b.inst.values()].reduce((s, l) => s + l.length, 0) };
  world.planner = planner; world.terrain = terrain; world.builder = b;
  window.__world = world; window.__scene = scene; window.__renderer = renderer;
  // debug: agents embedded in walls / far below their expected ground
  window.__col = (x, y) => { const o = []; for (let j = 0; j < 80; j++) { const v = b.G.get(Math.floor(x / 0.5), j, Math.floor(-y / 0.5)); if (v) o.push(j * 0.5 + ':' + v); } return { terrain: terrain.height(x, y), kind: planner.ownerAt(x, y)?.name, G: o.join(' ') }; };
  window.__agentCheck = () => {
    const bad = [];
    for (const a of pop.agents) {
      if (!a.active) continue;
      const v = b.G.get(Math.floor(a.x / 0.5), Math.floor((a.z + 1.2) / 0.5), Math.floor(-a.y / 0.5));
      if (v || world.blocked(a.x, a.y) && a.state === 'pause') bad.push([a.role, a.state, a.x.toFixed(1), a.y.toFixed(1), a.z.toFixed(1), v ? 'wall' : 'blocked']);
    }
    return bad;
  };
}
function countVoxels(g) { let n = 0; for (const c of g.chunks.values()) for (let i = 0; i < c.d.length; i++) if (c.d[i]) n++; return n; }

function buildInstances(b) {
  const P = PAL;
  // Low tier: columns from voxels twice as large (about 4x fewer triangles), and fewer
  // orchard trees and scrub (they are thinned out evenly, so the layout reads the same)
  const L = QS.lod;
  if (L > 1) for (const [name, list] of b.inst) {
    const keep = /^scrub/.test(name) ? 3 : /^(fig|pom)/.test(name) ? 2 : 1;
    if (keep > 1) b.inst.set(name, list.filter((_, i) => i % keep === 0));
  }
  const defs = {
    colApadana: [() => M.column({ h: 19.26, r: 0.8, base: 'square', composite: true, capital: 'bull', s: 0.16 * L }), 0.16 * L],
    colApadanaLion: [() => M.column({ h: 19.26, r: 0.8, base: 'bell', composite: true, capital: 'lion', s: 0.16 * L }), 0.16 * L],
    colGate: [() => M.column({ h: 16.66, r: 0.75, base: 'bell', composite: true, capital: 'bull', s: 0.16 * L }), 0.16 * L],
    colThrone: [() => M.column({ h: 12.96, r: 0.55, base: 'square', baseW: 1.9, capital: 'bull', cap: 0.72, s: 0.14 * L }), 0.14 * L],
    colThronePortico: [() => M.column({ h: 12.96, r: 0.6, base: 'bell', capital: 'human', cap: 0.75, s: 0.14 * L }), 0.14 * L],
    colPalace: [() => M.column({ h: 8.5, r: 0.4, base: 'square', baseW: 1.4, capital: 'bull', cap: 0.5, s: 0.12 * L }), 0.12 * L],
    colHarem: [() => M.column({ h: 6.2, r: 0.26, base: 'square', baseW: 0.9, capital: 'bull', cap: 0.36, s: 0.1 * L, fluted: false, shaft: P.plasterRed }), 0.1 * L],
    colTreasury: [() => M.column({ h: 9.5, r: 0.34, base: 'square', baseW: 1.1, capital: 'bull', cap: 0.42, s: 0.12 * L, fluted: false, shaft: P.plasterRed }), 0.12 * L],
    colPavilion: [() => M.column({ h: 4.2, r: 0.18, base: 'square', baseW: 0.6, capital: 'bull', cap: 0.26, s: 0.08 * L, fluted: false, shaft: P.lapis }), 0.08 * L],
    gateBull: [() => M.lamassu(false), 0.18],
    lamassu: [() => M.lamassu(true), 0.18],
    brazier: [() => M.brazier(), 0.1],
    procession0: [() => M.procession(1), 0.08],
    procession1: [() => M.procession(2), 0.08],
    procession2: [() => M.procession(3), 0.08],
    wingedDisc: [() => M.wingedDisc(), 0.1],
    pavilionRoyal: [() => M.pavilion(P.crimson, P.cloth, 1.6), 0.25],
    pavilionBlue: [() => M.pavilion(P.royalBlue, P.cloth, 1), 0.25],
    pavilionRed: [() => M.pavilion(P.crimson, P.glazeYellow, 1), 0.25],
    pavilionGold: [() => M.pavilion(P.saffron, P.white, 1), 0.25],
    pavilionGreen: [() => M.pavilion(P.greenCloth, P.cloth, 1), 0.25],
    horse: [() => M.horseModel(), 0.15],
  };
  for (let i = 0; i < 4; i++) {
    defs[`cypress${i}`] = [() => M.cypress(i + 1), 0.25, 'cypress'];
    defs[`pom${i}`] = [() => M.fruitTree('pomegranate', i + 1), 0.2, 'tree'];
    defs[`fig${i}`] = [() => M.fruitTree('fig', i + 11), 0.2, 'tree'];
    defs[`scrub${i}`] = [() => M.scrub(i + 1), 0.2, 'scrub'];
  }
  // group instance lists by geometry key
  const groups = new Map();
  const solid = (x, y, z) => b.G.get(Math.floor(x / 0.5), Math.floor(z / 0.5), Math.floor(-y / 0.5)) !== 0;
  const roofed = (x, y, z) => { for (let h = z + 3; h < z + 26; h += 0.5) if (b.R.get(Math.floor(x / 0.5), Math.floor(h / 0.5), Math.floor(-y / 0.5))) return true; return false; };
  const walled = (x, y, z) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => { for (let d = 1; d < 70; d += 0.5) if (solid(x + dx * d, y + dy * d, z + 2.5)) return true; return false; });
  for (const [name, list] of b.inst) {
    if (name === 'procession') { list.forEach((it, i) => push(groups, `procession${i % 3}`, it)); continue; }
    const key = defs[name] ? name : name.replace(/S$/, '');
    for (const it of list) {
      const enclosed = key.startsWith('col') && roofed(it[0], it[1], it[2]) && walled(it[0], it[1], it[2]);
      push(groups, enclosed ? key + '|in' : key, it);
    }
  }
  const matCache = new Map();
  const mats = (s, sway) => {
    const k = `${s}-${sway}`;
    if (!matCache.has(k)) {
      const amp = sway === 'cypress' ? 0.0017 : sway === 'tree' ? 0.0045 : sway === 'scrub' ? 0.01 : 0;
      matCache.set(k, makeVoxelMaterials(s, {
        key: k,
        vertexHead: amp ? '\nuniform float uTime;' : '',
        vertexBody: amp ? `
          #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
          float hh = max(position.y - 0.6, 0.0);
          float sw = hh * hh * ${amp.toFixed(4)};
          transformed.x += (sin(uTime * 1.3 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.0)) * sw;
          transformed.z += cos(uTime * 1.1 + ph * 1.3) * sw * 0.6;
          #endif` : '',
      }));
    }
    return matCache.get(k);
  };
  let tris = 0;
  const triLog = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const geoCache = new Map();
  for (const [gkey, list] of groups) {
    const key = gkey.split('|')[0];
    const def = defs[key];
    if (!def) { console.warn('no model for', key); continue; }
    if (!geoCache.has(key)) geoCache.set(key, def[0]());
    const geo = geoCache.get(key);
    const im = new THREE.InstancedMesh(geo, mats(def[1], def[2] ?? ''), list.length);
    list.forEach(([x, y, z, rot, sc], i) => {
      p.set(x, z, -y); q.setFromAxisAngle(up, rot); s.setScalar(sc ?? 1);
      m4.compose(p, q, s); im.setMatrixAt(i, m4);
    });
    im.castShadow = def[2] !== 'scrub';
    im.receiveShadow = true;
    im.computeBoundingSphere();
    if (gkey.endsWith('|in')) enclosedMeshes.push(im);
    scene.add(im);
    tris += (geo.index.count / 3) * list.length;
    triLog.push([gkey, list.length, geo.index.count / 3, (geo.index.count / 3) * list.length]);
  }
  triLog.sort((a, b) => b[3] - a[3]);
  console.log('[inst] ' + triLog.map(([k, n, t, T]) => `${k} x${n} @${t} = ${(T / 1e3).toFixed(0)}k`).join(' | '));
  return tris;
}
function push(m, k, v) { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }

// ---------------------------------------------------------------- input
let roofsOn = params.get('roofs') !== '0';
function action(k) {
  if (envoy?.active && (k === 'r' || k === 'f')) { toast(t('toast.busy')); return; }
  if (k === 'escape') { if (envoy?.active) envoy.exit(); else if (quiz?.active) quiz.exit(); else picker?.hide(); return; }
  if (k === 'r') { flyover = false; controls.autoRotate = false; tweenCamera(...VIEWS.home().map((v) => v.clone())); toast(t('toast.home')); }
  if (k === 'f') {
    flyover = !flyover;
    controls.autoRotate = flyover;
    if (flyover) {
      const dir = camera.position.clone().sub(controls.target).setY(0).normalize();
      const pos = FLY.target.clone().add(dir.multiplyScalar(FLY.dist)).setY(FLY.height);
      tweenCamera(pos, FLY.target, 2.2);
    }
    toast(t(flyover ? 'toast.flyOn' : 'toast.flyOff'));
  }
  if (k === 't') setMode(tod.cur === 'midday' ? 'sunset' : 'midday');
  if (k === 'v') { roofsOn = !roofsOn; roofMeshes.forEach((m) => (m.visible = roofsOn)); toast(t(roofsOn ? 'toast.roofsOn' : 'toast.roofsOff')); }
  if (k === 'h') document.body.classList.toggle('nohud');
}
window.addEventListener('keydown', (e) => { if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLButtonElement && e.key === ' ')) action(e.key.toLowerCase()); });
// the key badges double as buttons (phones have no keyboard)
document.querySelectorAll('#keys b[data-k]').forEach((el) => el.addEventListener('click', () => action(el.dataset.k)));

// ---------------------------------------------------------------- language
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
onLang(() => {
  if (tod) $('tod').textContent = t('tod.' + tod.cur);
  picker?.refresh();
  if (envoy?.active) envoy.render();
  quiz?.refresh();
  hudT = 0;
});

// ---------------------------------------------------------------- place info (hover / tap)
let picker = null, envoy = null, quiz = null, hover = null, hoverT = 0, down = null;
const cv = renderer.domElement;
cv.addEventListener('pointermove', (e) => {
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > (e.pointerType === 'mouse' ? 5 : 12)) down.moved = true;
  if (e.pointerType === 'mouse') {
    if (e.buttons) { if (!quiz?.locked) picker?.hide(); hover = null; return; }
    hover = { x: e.clientX, y: e.clientY, dirty: true };
  }
});
cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { hover = null; if (!quiz?.locked) picker?.hide(); } });
cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; if (e.pointerType !== 'mouse' && !quiz?.active) picker?.hide(); });
cv.addEventListener('pointerup', (e) => {
  const d = down; down = null;
  if (!d || d.moved || performance.now() - d.t > 450 || !picker) return;
  // quiz: a click or tap is an answer
  if (quiz?.active) { if (e.button === 0) quiz.answer(e.clientX, e.clientY); return; }
  if (e.pointerType === 'mouse') return;
  // H hides the key buttons too, so on touch a tap on the open sky brings the HUD back
  if (!picker.show(e.clientX, e.clientY, true)) document.body.classList.remove('nohud');
});
// quiz reveal: fly the camera to a footprint, then run `then`
function focusRect([x0, y0, x1, y1], then) {
  flyover = false; controls.autoRotate = false;
  const c = new THREE.Vector3((x0 + x1) / 2, 14, -(y0 + y1) / 2);
  const size = Math.max(x1 - x0, y1 - y0);
  const dir = camera.position.clone().sub(controls.target).setY(0).normalize();
  const pos = c.clone().add(dir.multiplyScalar(size * 1.3 + 45)).setY(c.y + size * 0.8 + 40);
  tweenCamera(pos, c, 1.4);
  setTimeout(then, 1450);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0, fps = 60, hudT = 0;
function updateShadowFrustum() {
  // fit the sun's shadow box to what the camera sees, snapped to texels to avoid shimmer
  const dist = camera.position.distanceTo(controls.target);
  const ext = THREE.MathUtils.clamp(dist * 0.95, 90, 520);
  const sc = sun.shadow.camera;
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 2400;
  sc.updateProjectionMatrix();
  const tgt = controls.target.clone();
  const texel = (2 * ext) / sun.shadow.mapSize.x;
  tgt.x = Math.round(tgt.x / texel) * texel; tgt.z = Math.round(tgt.z / texel) * texel;
  sun.target.position.copy(tgt);
  sun.position.copy(tgt).addScaledVector(sunVec, 900);
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const time = clock.elapsedTime;
  if (tod.k < 1) { tod.k = Math.min(1, tod.k + dt / 2.5); }
  const mode = blendMode(tod.from, tod.to, ease(tod.k));
  applyMode(mode);
  if (tod.k >= 0.5 && scene.environment !== envs[tod.cur] && envs[tod.cur]) scene.environment = envs[tod.cur];
  if (camTween) {
    camTween.k = Math.min(1, camTween.k + dt / camTween.dur);
    const e = ease(camTween.k);
    camera.position.lerpVectors(camTween.p0, camTween.p1, e);
    controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (camTween.k >= 1) camTween = null;
  }
  controls.autoRotateSpeed = 0.55;
  if (envoy?.active) envoy.update(dt, time);
  controls.update(dt);
  updateShadowFrustum();
  const showIn = !roofsOn || camera.position.y < 42;
  for (const m of enclosedMeshes) m.visible = showIn;
  if (pop) pop.update(dt, time);
  if (life) life.update(dt, time);
  else sharedUniforms.uTime.value = time;
  renderer.info.reset();
  composer.render(dt);
  // HUD
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  hudT -= dt;
  if (hudT <= 0 && world.stats) {
    hudT = 0.5;
    const ps = pop.stats();
    const info = renderer.info.render;
    $('stats').innerHTML = `<div dir="ltr">${fps.toFixed(0)} fps · ${(info.triangles / 1e6).toFixed(2)}M tris · ${info.calls} draws</div><div dir="auto">${t('stats.people', { n: ps.active, w: ps.walking, g: ps.guards })}</div>`;
    window.__perf = { fps, tris: info.triangles, calls: info.calls, ...ps };
  }
  if (picker && hover) {
    hoverT -= dt;
    // re-pick on mouse moves, and a few times a second while the camera drifts under a still mouse
    const modal = $('dialog').classList.contains('on');
    if (modal || quiz?.locked) { /* keep what is shown */ }
    else if ((hover.dirty && hoverT <= 0) || hoverT < -0.25) {
      hover.dirty = false; hoverT = 0.05;
      if (quiz?.active) picker.show(hover.x, hover.y, false, { card: false, people: false });
      else picker.show(hover.x, hover.y, false);
    }
  }
  picker?.update();
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

(async () => {
  const [p0, t0] = (VIEWS[params.get('view')] ?? VIEWS.home)();
  camera.position.copy(p0); controls.target.copy(t0);
  controls.update();
  try {
    const q = await chooseQuality();
    if (q !== Q) applyQuality(q);
    await generate();
  } catch (e) {
    $('load-label').textContent = t('load.fail', { e: e.message });
    console.error(e);
    throw e;
  }
  { const [p2, t2] = (VIEWS[params.get('view')] ?? VIEWS.home)(); camera.position.copy(p2); controls.target.copy(t2); controls.update(); }
  const startMode = params.get('tod') === 'sunset' ? 'sunset' : 'midday';
  tod = { from: MODES[startMode], to: MODES[startMode], k: 1, cur: startMode };
  $('tod').textContent = t('tod.' + startMode);
  scene.environment = envs[startMode];
  roofMeshes.forEach((m) => (m.visible = roofsOn));
  if (params.has('fly')) { flyover = true; controls.autoRotate = true; }
  picker = new PlacePicker({ world, camera, scene, dom: renderer.domElement, getRoofs: () => roofsOn, getPeople: () => pop });
  window.__pick = (x, y, o) => picker.pick(x, y, o);
  const home = () => { tweenCamera(...VIEWS.home().map((v) => v.clone())); };
  quiz = new Quiz({ picker, focus: focusRect, overview: home, onExit: () => {}, onEnvoy: () => startEnvoy() });
  envoy = new Envoy({ world, scene, camera, controls, pop, toast, onExit: (walked) => { if (walked) home(); }, onQuiz: () => startQuiz() });
  function startEnvoy() { if (quiz.active) quiz.exit(); flyover = false; controls.autoRotate = false; camTween = null; picker.hide(); envoy.open(); }
  function startQuiz() { if (envoy.active) envoy.exit(); flyover = false; controls.autoRotate = false; home(); quiz.start(); }
  document.querySelector('[data-mode=envoy]').addEventListener('click', startEnvoy);
  document.querySelector('[data-mode=quiz]').addEventListener('click', startQuiz);
  window.__envoy = envoy; window.__quiz = quiz;
  if (params.get('mode') === 'envoy') startEnvoy();
  if (params.get('mode') === 'quiz') startQuiz();
  $('loader').classList.add('done');
  window.__ready = true;
  window.__quality = Q;
  diag('ready');
  requestAnimationFrame(frame);
})();
