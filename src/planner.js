// City-planning allocator: a strict 2D occupancy grid (1 m cells, site plan coords).
// Every palace, wall, hall, stall, path and garden reserves its bounding box here
// before any voxel is placed; overlapping requests are rejected.
import { WORLD } from './site.js';

export const K = { FREE: 0, BUILDING: 1, PATH: 2, WATER: 3, GARDEN: 4, PLAZA: 5, STAIR: 6, CLIFF: 7, PLANT: 8 };
const NAMES = Object.fromEntries(Object.entries(K).map(([k, v]) => [v, k]));

export class Planner {
  constructor() {
    this.w = WORLD.x1 - WORLD.x0;
    this.h = WORLD.y1 - WORLD.y0;
    this.cells = new Uint8Array(this.w * this.h);
    this.owner = new Int16Array(this.w * this.h).fill(-1);
    this.items = [];
    this.rejected = [];
  }
  idx(x, y) {
    const i = Math.floor(x - WORLD.x0), j = Math.floor(y - WORLD.y0);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }
  kindAt(x, y) { const i = this.idx(x, y); return i < 0 ? K.CLIFF : this.cells[i]; }
  ownerAt(x, y) { const i = this.idx(x, y); return i < 0 ? null : this.items[this.owner[i]] ?? null; }
  // rect = [x0, y0, x1, y1] (plan metres). `over` = kinds this request may overwrite.
  free(rect, over = []) {
    const [x0, y0, x1, y1] = norm(rect);
    for (let y = Math.round(y0); y < Math.round(y1); y++)
      for (let x = Math.round(x0); x < Math.round(x1); x++) {
        const k = this.kindAt(x + 0.5, y + 0.5);
        if (k !== K.FREE && !over.includes(k)) return false;
      }
    return true;
  }
  reserve(name, rect, kind = K.BUILDING, over = []) {
    rect = norm(rect);
    if (!this.free(rect, over)) {
      this.rejected.push({ name, rect, kind });
      return false;
    }
    const id = this.items.length;
    this.items.push({ name, rect, kind });
    const [x0, y0, x1, y1] = rect;
    for (let y = Math.round(y0); y < Math.round(y1); y++)
      for (let x = Math.round(x0); x < Math.round(x1); x++) {
        const i = this.idx(x + 0.5, y + 0.5);
        if (i >= 0) { this.cells[i] = kind; this.owner[i] = id; }
      }
    return true;
  }
  // Fixed hero structures must never fail: throw loudly so the layout gets fixed.
  must(name, rect, kind = K.BUILDING, over = []) {
    if (!this.reserve(name, rect, kind, over)) {
      const hit = this.items.find((it) => overlaps(it.rect, norm(rect)) && !over.includes(it.kind));
      console.error(`[planner] hero structure "${name}" overlaps "${hit?.name}"`, rect, hit?.rect);
    }
  }
  report() {
    const by = {};
    for (const it of this.items) by[NAMES[it.kind]] = (by[NAMES[it.kind]] ?? 0) + 1;
    return { placed: this.items.length, rejected: this.rejected.length, byKind: by };
  }
}

function norm([a, b, c, d]) { return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }
export function overlaps(a, b) { return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; }
