# Voxel Persepolis

A procedural voxel reconstruction of **Persepolis (Takht-e Jamshid / Pārsa) c. 340 BC**, at the height of the Achaemenid Empire, running in the browser with Three.js.

**Live:** https://persepolis.farzadsw.com/

The whole site is generated at load time:
- The Great Terrace with the Grand Stairway, Gate of All Nations, Apadana, Hall of 100 Columns, Tachara, Hadish, Tripylon, Treasury and the rock-cut royal tombs.
- The Kuh-e Rahmat cliffs behind it and the Marvdasht plain below, with paradise gardens, a bazaar, an administrative quarter and an encampment.
- About 330 citizens, Immortals and envoy processions walking a waypoint graph, plus chariots, carts, flickering braziers, waving banners and birds.

Building positions follow Schmidt, *Persepolis I* (1953), Fig. 21.

## Controls
| Input | Action |
|---|---|
| Left drag / one finger | Rotate |
| Right drag / two fingers | Pan (two fingers also zoom) |
| Scroll | Zoom |
| Hover / tap | Name and history of a building, district or person |
| R | Re-centre on the Apadana |
| F | Flyover |
| T | Midday / sunset with glowing braziers |
| V | Cut away roofs |
| H | Hide the HUD |

On a phone, tap the key badges in the corner panel.

URL options: `?view=gate|stair|apadana|inside|throne|south|plain|market|tombs|top|camp|garrison`, `?tod=sunset`, `?roofs=0`, `?fly`, `?people=N`.

## Run
```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## How it works
- **Voxel engine** (`src/voxel.js`): sparse 32³ chunks, greedy meshing with per-vertex ambient occlusion, and a shader that adds per-voxel colour jitter and grid lines.
- **Planner** (`src/planner.js`): a strict 1 m occupancy grid. Every building, path, garden and stall reserves its footprint before any voxel is placed, so nothing overlaps.
- **World** (`src/terrain.js`, `src/terrace.js`, `src/lowercity.js`): terrain at 1 m, architecture at 0.5 m, and hero models such as columns, lamassu and trees as instanced meshes.
- **Life** (`src/population.js`, `src/life.js`): citizens in a single InstancedMesh with Dijkstra routing, conversation pauses and processions.
- **Info** (`src/places.js`): hover and tap picking marches the view ray through the voxel data and asks the planner who owns the cell.
