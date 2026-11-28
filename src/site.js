// Site layout. Plan coordinates are Schmidt's site grid in metres (x = site east,
// y = site north), taken from ../persepolis/data/site.json (Schmidt 1953 Fig. 21).
// three.js mapping: X = x, Y = elevation, Z = -y.

export const WORLD = { x0: -520, x1: 332, y0: -340, y1: 360 };

// Terrace outline (S53-F21 trace, +-3 m)
export const TERRACE_POLY = [[-190, 295], [-138, 297], [-75, 292], [-72, 262], [-20, 250], [95, 230], [120, 222], [135, 140], [120, 60], [100, -110], [110, -160], [10, -165], [0, -174.5], [-30, -175.0], [-30, -182.5], [-93, -182.5], [-93, -175.0], [-141.9, -173.2], [-141.9, -164.5], [-149.4, -164.3], [-149.0, -156.4], [-156.0, -158.5], [-160.6, -137.6], [-168.1, -138.9], [-171.2, -121.0], [-200, -120], [-200, -60], [-203, 40], [-203, 120], [-195, 120], [-195, 230], [-192, 230]];

export function inPoly(x, y, poly = TERRACE_POLY) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Terrace levels (m above Schmidt datum = plain at the stair foot)
export const LV = { plain: 0, main: 12, south: 15, low: 9 };

// Grand Stairway (S53 p.64, F21)
export const STAIR = {
  face: -195, lowerX: [-194.5, -187.5], upperX: [-187.5, -180], landing: [173, 195], bottom: [178, 190],
  lowN: [190, 213], lowS: [155, 178], landN: [213, 220.5], landS: [147.5, 155], top: 12, mid: 6.5,
  zone: [-195.5, 147, -179.5, 221],
};

export const B = {
  gate: { c: [-146.3, 184.8], inner: 24.75, wall: 4.5, colSpacing: 8.3, colH: 16.66 },
  armyStreet: { x: [-128, -20], y: [180.4, 190.1] },
  unfinished: { c: [9.7, 164.0], inner: 22, colSpacing: 9.4 },
  apadana: { c: [-130.6, 57.3], inner: 60.5, wall: 5.32, spacing: 8.65, portico: 18, floor: 14.5 },
  throne: { c: [14.3, 30.8], inner: 68.5, wall: 3.6, spacing: 6.47, colH: 12.96 },
  council: { c: [-52.0, -20.5] },
  tachara: { c: [-157.5, -21.8], w: 30, d: 40, floor: 18 },
  hadish: { c: [-110.8, -96.5], w: 60, d: 40, floor: 18 },
  palaceH: { c: [-166, -98], w: 34, d: 36 },
  palaceG: { c: [-115, -35], w: 30, d: 26 },
  palaceD: { c: [-65, -95], w: 28, d: 30 },
  harem: { x: [-36, 3], y: [-150, -40] },
  treasury: { x: [10, 86], y: [-157, -22] },
  tombN: { x: 196, y: 78 },
  tombS: { x: 172, y: -128 },
};

export function terraceLevel(x, y) {
  if (!inPoly(x, y)) return null;
  if (x > -40 && y < -18) return LV.low;
  if (x < -40 && y < -6) return LV.south;
  return LV.main;
}

// Lower plain (Zone D) layout
export const PLAIN = {
  avenueY: 184, avenueW: 14, avenueX: [-505, -236],
  forecourt: [-236, 160, -197, 208],
  gardenN: [-430, 210, -300, 305],
  gardenS: [-430, 63, -300, 158],
  canalX: -452,
  market: [-292, 104, -240, 162],
  admin: [-296, 212, -238, 318],
  camp: [-500, -80, -300, 40],
  roadNS: -470,
  crossRoadY: 52,
};

export const site2w = (x, y) => [x, -y]; // returns three X, Z
