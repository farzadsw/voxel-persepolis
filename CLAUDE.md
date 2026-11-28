# Voxel Persepolis (games/voxel_persia)

Procedural voxel-art simulation of Persepolis (Takht-e Jamshid) c. 340 BC in Three.js 0.170 + Vite. Building positions come from Schmidt 1953 Fig. 21 via `../persepolis/data/site.json` (copied into `src/site.js`).

**Before doing anything: read `PROGRESS.md` and continue with the first open item.**

## Run
- `npm run dev` (Vite, port 5173) · `npm run build` → `dist/`.
- Repo: github.com/farzadsw/voxel-persepolis (public; remote uses the `github-farzadsw` SSH alias). Live: https://persepolis.farzadsw.com/ — publish with `./deploy.sh` (build + rsync to `server:/var/www/persepolis`). The Caddy block lives in `~/projects/website/deploy/Caddyfile`; visitors are counted from `/var/log/caddy/persepolis.log` by `webstats` on the server (`ssh server webstats`, hourly HTML report in `/root/stats/persepolis.html`).
- Screenshots: start `npx vite --port 5199 --strictPort`, then `node tools/shot.mjs <outdir> view[:tod[:roofs]] ...` (views in `VIEWS` in `src/main.js`: home gate stair apadana inside throne south plain market tombs top camp garrison; `tod` = sunset; roofs `0` = cut away). Env: `UNCAP=1` uncapped fps, `CHECK=n` agent-in-wall check every 5 s, `LOGS=0`, `WAIT=ms`. Uses the newest cached Playwright `chromium-*` (real GPU via Vulkan; the headless shell has none).
- URL params: `?q=high|medium|low` (quality tier, see `TIERS` in main.js; skips the loading-screen question, as does `?shot`; phones are recommended Low; `min` = alias of low), `?lang=en|fa|ja`, `?mode=envoy|quiz`, `?view=`, `?tod=sunset`, `?roofs=0`, `?fly`, `?people=N`.
- Keys: R recentre, F flyover, T time of day, V cut away roofs, H hide HUD (the key badges are also tap buttons). Hover (mouse) / tap (touch) shows place or person info.

## Code
- `voxel.js`: sparse 32³ chunk grid, greedy mesher with per-vertex AO, voxel shader (per-voxel colour jitter + grid lines). Material class by palette id range (`palette.js`): <200 stone, 200+ metal, 220+ water, 230+ emissive.
- Grids: terrain 1 m (`terrain.js`, + 4 m outer ring), architecture 0.5 m (`builder.G`), roofs 0.5 m (`builder.R`, toggleable). Hero models (`models.js`) at 0.08–0.3 m, drawn as InstancedMesh.
- `planner.js`: 2D 1 m occupancy grid; every structure reserves its rect first (`must` for heroes logs overlaps).
- `terrace.js` (Zones A–C), `lowercity.js` (Zone D + scatter), `population.js` (one InstancedMesh, waypoint graph, pauses, processions, guards), `life.js` (vehicles, flames/lights, banners, birds), `places.js` (hover/tap info: `PLACES` table keyed by planner reservation names + district zones; picking ray-marches terrain + `G`/`R` grids, people by screen distance), `envoy.js` (Envoy's Journey: nation choice, third-person walker with voxel collision via `groundAt` + head-room check, gold trail along `pop.route(procStart, apadanaNode)`, 5 stages, throne scene), `quiz.js` (8 random clues from 16, answers are `PLACES` ids), `i18n.js` (ALL user-visible text in en/fa/ja: `t(key, vars)`, `data-i18n`/`data-i18n-html` in index.html; Persian sets `dir=rtl`. Any new text needs all three languages), `main.js` (renderer, sky/time of day, controls, HUD, generation, mode wiring).
- Debug in the page: `__agentCheck()` (agents inside walls), `__pick(sx, sy, {people})` (what is under a screen point), `__envoy` / `__quiz` (mode state; e2e tests drive `__envoy.joy`), `__col(x, y)` (voxels in a column + planner owner), `__perf`, `__world.stats`. Headless Chrome always loses the WebGL context once at about 0.9 s and recovers; harmless. A context loss after `__ready` shows the #lost overlay and sends `./diag?ev=lost&q=&gpu=&dpr=&w=&h=` (and `ev=ready` on every successful load) (a 404 that is logged by Caddy: `ssh server "grep diag /var/log/caddy/persepolis.log"`).
- Grid meshes store Int16 voxel-index positions (mesh.scale = voxel size); their materials need `gridUnits: true` (uVox = 1). Hero models keep Float32 positions.
- Site coords: x east, y north; three.js X = x, Y = up, Z = -y. Model facing angle = atan2(dy, dx); relief panels (face +Z) use angle + π/2.
