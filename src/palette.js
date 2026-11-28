// Achaemenid palette. Voxel ids index this table.
// Material class by id range: <200 matte stone/earth, 200-219 metal (gold/bronze),
// 220-229 water, 230+ emissive (fire, glowing).

const P = {};
const COLORS = new Array(256).fill(null);
let next = 1;
function def(name, hex, id) {
  const i = id ?? next++;
  P[name] = i;
  COLORS[i] = hex;
  return i;
}

// --- stone
def('limestone', 0xd9cdb4);
def('limestone2', 0xcfc2a6);
def('limestoneDark', 0xb8aa8e);
def('paving', 0xe2d8c3);
def('paving2', 0xdad0ba);
def('pavingJoint', 0xbfb39a);
def('processional', 0xeee6d3);
def('paleGrey', 0xddd5c4);
def('paleGrey2', 0xd3cab8);
def('paving3', 0xd4c9b2);
def('greyStone', 0xa8a399);
def('basalt', 0x3a3836);
def('basalt2', 0x4a4643);
def('basaltPolish', 0x2c2a29);
def('cliff', 0xb9a88c);
def('cliff2', 0xa8977b);
def('cliff3', 0x93836a);
def('cliffShadow', 0x7f705a);
def('scree', 0xc4b494);
def('retaining', 0xc8b998);
def('retaining2', 0xbcae8f);
// --- earth
def('earth', 0xc7a26f);
def('earth2', 0xbb9563);
def('earthDark', 0xa47f52);
def('road', 0xd2b282);
def('road2', 0xc9a877);
def('field', 0x9a9a52);
def('field2', 0x8c9147);
def('fieldDry', 0xb9a564);
def('grass', 0x7f9a48);
def('grass2', 0x6e8c3d);
def('mud', 0x8d6b45);
// --- mudbrick & plaster
def('mudbrick', 0xb98a5a);
def('mudbrick2', 0xad7f52);
def('mudbrickDark', 0x96704a);
def('plasterGreen', 0xb5b1a0);
def('plasterRed', 0x9b4a36);
def('terracotta', 0xb5603d);
def('terracotta2', 0xa25233);
def('floorRed', 0x8e3f2e);
// --- glazed / colour
def('lapis', 0x26529c);
def('lapisDark', 0x1b3b74);
def('turquoise', 0x2fa8a0);
def('turquoise2', 0x55c2b6);
def('glazeWhite', 0xe8e2cf);
def('glazeYellow', 0xd9a83a);
def('crimson', 0x9e1f2c);
def('purple', 0x5d2a6e);
def('royalBlue', 0x2a3f8f);
def('saffron', 0xe0952a);
def('white', 0xf1ece0);
def('cloth', 0xe8dcc0);
def('clothStripe', 0xb5382c);
def('greenCloth', 0x2f6f4a);
// --- wood
def('cedar', 0xc9a27a);
def('cedar2', 0xbf966c);
def('cedarDark', 0x9c7450);
def('cedarLight', 0xd8b088);
def('timber', 0x6f4a2c);
def('roofMud', 0xc4a77e);
def('roofMud2', 0xb89b73);
// --- plants
def('cypress', 0x2f5530);
def('cypress2', 0x274a2a);
def('cypress3', 0x3a6537);
def('leaf', 0x4f7a34);
def('leaf2', 0x5d8a3b);
def('leafDark', 0x3e6529);
def('figLeaf', 0x5f8f3e);
def('trunk', 0x5d4630);
def('scrub', 0x7a7f45);
def('scrub2', 0x8c8650);
def('scrubDry', 0xa59a63);
def('pomegranate', 0xc0262f);
def('fig', 0x6b3d5c);
def('flowerPink', 0xe07a9a);
def('flowerWhite', 0xf3eee2);
// --- creatures / misc
def('horse', 0x8b5a3a);
def('horse2', 0x5a3d2a);
def('horseWhite', 0xd8d0c0);
def('ox', 0x9c7b5a);
def('skin', 0xc08c66);
def('black', 0x1c1a19);
def('drainDark', 0x4f4a42);
def('ash', 0x5a524a);

// --- metal (200+)
def('gold', 0xd9b866, 200);
def('bronze', 0xa87436, 201);
def('goldDark', 0xb8964a, 202);
// --- water
def('water', 0x2f6f9f, 220);
def('waterDeep', 0x245a86, 221);
// --- emissive
def('fire', 0xffa23a, 230);
def('fireCore', 0xffe08a, 231);
def('ember', 0xff5a1f, 232);

export const PAL = P;
export const PALETTE = COLORS;
export function matClass(id) {
  if (id >= 230) return 3;
  if (id >= 220) return 2;
  if (id >= 200) return 1;
  return 0;
}
