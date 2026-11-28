# Voxel Persepolis (games/voxel_persia)

Procedural voxel-art simulation of Persepolis (Takht-e Jamshid) c. 340 BC in Three.js 0.170 + Vite. Building positions come from Schmidt 1953 Fig. 21 via `../persepolis/data/site.json` (copied into `src/site.js`).

**Before doing anything: read `PROGRESS.md` and continue with the first open item.**

## Run
- `npm run dev` (Vite, port 5173) · `npm run build` → `dist/`.
- Screenshots: start `npx vite --port 5199 --strictPort`, then `node tools/shot.mjs <outdir> view[:tod[:roofs]] ...` (views in `VIEWS` in `src/main.js`: home gate stair apadana inside throne south plain market tombs top camp garrison; `tod` = sunset; roofs `0` = cut away). Env: `UNCAP=1` uncapped fps, `CHECK=n` agent-in-wall check every 5 s, `LOGS=0`, `WAIT=ms`. Uses the cached Playwright chromium-1248 (real GPU via Vulkan).
- URL params: `?view=`, `?tod=sunset`, `?roofs=0`, `?fly`, `?people=N`.
- Keys: R recentre, F flyover, T time of day, V cut away roofs, H hide HUD.

## Code
- `voxel.js`: sparse 32³ chunk grid, greedy mesher with per-vertex AO, voxel shader (per-voxel colour jitter + grid lines). Material class by palette id range (`palette.js`): <200 stone, 200+ metal, 220+ water, 230+ emissive.
- Grids: terrain 1 m (`terrain.js`, + 4 m outer ring), architecture 0.5 m (`builder.G`), roofs 0.5 m (`builder.R`, toggleable). Hero models (`models.js`) at 0.08–0.3 m, drawn as InstancedMesh.
- `planner.js`: 2D 1 m occupancy grid; every structure reserves its rect first (`must` for heroes logs overlaps).
- `terrace.js` (Zones A–C), `lowercity.js` (Zone D + scatter), `population.js` (one InstancedMesh, waypoint graph, pauses, processions, guards), `life.js` (vehicles, flames/lights, banners, birds), `main.js` (renderer, sky/time of day, controls, HUD, generation).
- Debug in the page: `__agentCheck()` (agents inside walls), `__col(x, y)` (voxels in a column + planner owner), `__perf`, `__world.stats`. Headless Chrome always loses the WebGL context once at about 0.9 s and recovers; harmless.
- Site coords: x east, y north; three.js X = x, Y = up, Z = -y. Model facing angle = atan2(dy, dx); relief panels (face +Z) use angle + π/2.
