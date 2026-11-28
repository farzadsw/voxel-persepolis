# Progress

## Done (2026-11-27)
- Voxel engine, terrain (plain, terrace levels 12/15/9, stratified Kuh-e Rahmat cliffs, 4 m outer ring), planner.
- Zone A: Grand Stairway (double-reversed), Gate of All Nations (bulls W, lamassu E, 4 columns, frieze, merlons, standards), Army Street, Apadana (podium, 72 columns, towers, porticoes, N/E stairs with procession reliefs).
- Zone B: Hall of 100 Columns, Unfinished Gate, Tripylon, Tachara, Palace G/H/D, Hadish, Harem, Treasury BSP maze, stairs between levels, drain covers + outfalls.
- Zone C: two rock-cut cruciform tombs. Zone D: avenue with cypresses, two chahar-bagh gardens + canal/channels/pools/pavilions, market, mudbrick quarter, royal camp, fields.
- 330 agents (44 Immortals, processions up the stair), 6 chariots/carts, braziers + sunset lights, waving banners, birds, cypress sway, midday/sunset, bloom, shadows. ~170 fps uncapped at 1600x900 on RTX 5070.

## Done (2026-11-28)
- Agents no longer end up inside walls: spawns scan the full column, the 0.5 m crack beside the Grand Stairway is filled, aisles are kept through the market, and garden gate nodes sit on the walkway (`CHECK=10` clean for 50 s on several views).
- Context loss at about 0.9 s happens on a bare three.js page too (headless Chrome on Vulkan), so it isn't our bug. Env maps are now rebuilt on `webglcontextrestored`.
- Planner: no hero rejections. Fixed South court way, Admin lane and Horse lines; the remaining rejections are random stalls, tents and trees.
- Tombs carved as cruciform recesses into the cliff (`b.terrainCarves` removes the 1 m rock there). Mudbrick fortification with towers along the north and east edges; garrison barracks with guards.
- Fixed: toggling T at runtime rendered black (Color copied from a number, giving NaN). Keys R, F, T, V tested in the browser.
- `vite.config.js`: relative base, so `dist/` works from any path.

## Done (2026-11-28, later)
- Hover / tap info cards for 27 places (every hero building, tombs, districts, terrace, mountain, plain) and for people (Immortals, envoy processions, nobles, scribes, townspeople), with a gold outline around the building's footprint.
- Key badges work as tap buttons; touch hint text; stats panel hidden on phones.
- Public repo github.com/farzadsw/voxel-persepolis; live at https://persepolis.farzadsw.com/ (Caddy static site + access log counted by webstats).

## Done (2026-11-28, evening)
- Languages: English / Persian (RTL, Vazirmatn) / Japanese (Noto) for every UI string, loader step, place and person card, journey and quiz. Picker in the title block; remembered in localStorage; `?lang=`.
- Envoy's Journey: choose 1 of 6 nations, walk (WASD/arrows/Shift, joystick on touch) from the avenue up the Grand Stairway, through the Gate, up the Apadana north stair to the enthroned king. Autopilot e2e completes it in ~40 s running.
- Quiz "Find it!": 8 of 16 clues, 2/1/0 points, reveal flies the camera to the answer, best score saved.
- Fixed a 0.5 m crack along the whole Grand Stairway block (terrain recess cut to whole metres, stone fill stopped at -179.5).

## Done (2026-11-28, night)
- Credit: "by Farzad Ahmadinejad · farzadsw.com" under the title and on the loader (en/fa/ja), README, meta author.
- Phone white screen on rotate: GPU memory. Rotating uploads the chunks that were off screen, and the phone drops the WebGL context (Android shows it white). Fixes: grid geometry stored as Int16 voxel indices (mesh scaled by voxel size, `gridUnits` materials) + Uint8 colours, 141 MB -> 73 MB; quality tiers (`?q=high|low|min`, touch devices default to low: DPR 1.5, 2048 shadows, no bloom/MSAA, 240 people); context-loss overlay offering a lighter reload; `/diag?ev=lost&gpu=...` beacon lands in the Caddy log (grep `diag` in /var/log/caddy/persepolis.log).

- Journey goal card collapses to a one-line bar (step · goal · distance) 10 s after each new step; toggle button ▴/▾, tap the bar to expand; each new step re-expands it and restarts the countdown.

- Loading screen asks first: language (English / فارسی / 日本語) and quality, Normal (= high) or Light (= low), with the device's default marked Recommended and the last choice focused. Generation starts after the choice; `?q=` and `?shot` skip the question. Quality is applied with `applyQuality()` (pixel ratio, shadows, bloom pass, people) before anything is drawn; the canvas no longer requests MSAA (the composer's targets never used it).

- Loading screen background: the owner's overview screenshot, as `public/loading-1920.webp` (199 KB) and `loading-1100.webp` (72 KB, screens ≤ 1100 px), under a dark vignette with a translucent panel.

- Three quality tiers (owner's phone, PowerVR D-Series DXT-48-1536, lost the context in the old Light = now Medium, 7 diag reports; none at ?q=min). High = old Normal; Medium = old Light (2048 shadows, DPR 1.5, no bloom); Low = new: no shadows, DPR 1, columns at 2x voxel size, outer ring at 8 m blocks, scrub 1/3, fig/pom 1/2, 160 people. Phone-screen peak while rotating: Medium 6.18M tris, Low 2.22M. Phones are recommended Low. `?q=min` is an alias of low. A `diag?ev=ready` beacon now logs the tier + GPU of each load (with `ev=lost` this shows which tiers hold on which GPUs).

## Next
- [ ] Confirm Low on the owner's Android phone (grep diag in the Caddy log: ready vs lost). If Low still fails: cut far terrain chunks by distance, simpler tree models.
- [ ] Game ideas kept for later: "The Poisoned King" hidden-role multiplayer (338 BC, Bagoas), talk-to-NPC with an LLM via a server proxy, timeline 518–330 BC / builder mode, Treasury heist (stealth past Immortal patrols).
- [ ] Phone/low-GPU quality setting (pixel ratio, shadow map size, bloom off, fewer trees). About 7-8M tris/frame incl. shadows on the home view.
- [ ] Generation takes ~7 s on the main thread: move meshing to a Web Worker if load time matters.
- [ ] Polish: relief panels on the stair parapets follow the slope; more varied procession panels; interior details (thrones, hangings) for roofs-off views.
