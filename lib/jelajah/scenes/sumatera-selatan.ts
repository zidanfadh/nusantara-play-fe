/**
 * Sumatera Selatan pilot scene (Phase 11): a small riverside village square, walkable in about two
 * minutes. A calm river along the north side, three raised houses ("terinspirasi rumah limas", built
 * procedurally), six PROT stands around a central plaza, trees and props from the Kenney Nature Kit.
 *
 * Phase 35: the houses are Rumah Limas after the design team's reference (lib/jelajah/rumah-adat/rumah-limas.ts):
 * the rumah utama in the north-west slot, two smaller variants, all facing the plaza.
 *
 * Only `import type` here (see types.ts). No cultural facts: every visible text comes from PROT data
 * or is neutral UI text.
 */
import type { DecorDef, HouseDef, NatureModel, SceneDefinition, StandDef } from './types';

const PLAZA = { x: 0, z: 1, radius: 6.5 } as const;
const STAND_RING = 9;

/** Rotation that makes an object at (x, z) face the point (tx, tz). */
function facing(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(tx - x, tz - z);
}

/** Stand on the ring around the plaza; `deg` is the compass angle (0 = north, 90 = east). */
function ringStand(deg: number): StandDef {
  const a = (deg * Math.PI) / 180;
  const x = round(PLAZA.x + STAND_RING * Math.sin(a));
  const z = round(PLAZA.z - STAND_RING * Math.cos(a));
  return { x, z, rotation: facing(x, z, PLAZA.x, PLAZA.z) };
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Phase 35: a Rumah Limas facing the plaza (the ridge runs along its front). */
function limas(x: number, z: number, main: boolean, width: number, depth: number): HouseDef {
  return {
    x,
    z,
    rotation: facing(x, z, PLAZA.x, PLAZA.z),
    width,
    depth,
    floorHeight: main ? 1.9 : 1.7,
    wallHeight: main ? 2.5 : 2.3,
    roofHeight: main ? 4.9 : 3.9,
    style: 'rumah-limas',
    ...(main ? { main: true } : {}),
  };
}

/** Small deterministic generator (same layout on every device and every build). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Order = assignment order of the PROT (sorted by name): NW, NE, E, SE, SW, W.
const stands: StandDef[] = [330, 30, 90, 150, 210, 270].map(ringStand);

const houses: HouseDef[] = [limas(-15.6, -4.8, true, 9, 6.6), limas(15.4, -5, false, 7, 5.4), limas(-14.8, 10.6, false, 6.6, 5)];

const decor: DecorDef[] = [
  // Palms along the river bank (block the player).
  { model: 'tree_palmTall', x: -17, z: -11.6, rotation: 0.4, scale: 1.6, collide: 0.45 },
  { model: 'tree_palmBend', x: -11.5, z: -12, rotation: 2.1, scale: 1.5, collide: 0.45 },
  { model: 'tree_palmShort', x: -6.5, z: -11.4, rotation: 1.2, scale: 1.5, collide: 0.45 },
  { model: 'tree_palmTall', x: 6.8, z: -11.8, rotation: 3.0, scale: 1.7, collide: 0.45 },
  { model: 'tree_palmBend', x: 12, z: -11.5, rotation: 5.1, scale: 1.5, collide: 0.45 },
  { model: 'tree_palmShort', x: 17.5, z: -11.9, rotation: 0.9, scale: 1.4, collide: 0.45 },
  // Bamboo clumps and bushes beside the houses.
  // (Phase 35: moved from (-18.2, -0.5), where the larger rumah utama stands.)
  { model: 'crops_bambooStageA', x: -18.6, z: 2, rotation: 0.3, scale: 2.4, collide: 0.7 },
  { model: 'crops_bambooStageA', x: 18.2, z: -0.8, rotation: 1.7, scale: 2.4, collide: 0.7 },
  { model: 'crops_bambooStageA', x: -18.4, z: 4.2, rotation: 2.6, scale: 2.1, collide: 0.6 },
  // (Phase 35: moved from (-18, -9), where the larger rumah utama stands.)
  { model: 'plant_bushLarge', x: -13.6, z: -11.2, rotation: 0.5, scale: 1.6, collide: 0.6 },
  { model: 'plant_bushLarge', x: 18, z: -9.2, rotation: 2.5, scale: 1.6, collide: 0.6 },
  { model: 'plant_bush', x: 9.5, z: -9.8, rotation: 1.1, scale: 1.4, collide: 0.5 },
  { model: 'plant_bush', x: -9.4, z: -9.6, rotation: 4.1, scale: 1.4, collide: 0.5 },
  // Props near the houses.
  { model: 'log_stack', x: -11.4, z: -9.3, rotation: 1.6, scale: 1.3, collide: 0.8 },
  { model: 'log_stack', x: 17.8, z: 2.2, rotation: 0.1, scale: 1.3, collide: 0.8 },
  // (Phase 35: moved from (-11.2, -1.6) and (-11.6, -0.6), where the rumah utama's front stairs stand.)
  { model: 'pot_large', x: -12.4, z: 3.2, rotation: 0.4, scale: 1.2, collide: 0.6 },
  { model: 'pot_small', x: -11.7, z: 4.1, rotation: 1.2, scale: 1.3, collide: 0.4 },
  { model: 'pot_large', x: 11.3, z: -1.5, rotation: 2.4, scale: 1.2, collide: 0.6 },
  { model: 'stump_round', x: 4.8, z: 13.5, rotation: 0.6, scale: 1.5, collide: 0.45 },
  { model: 'stump_round', x: -5.6, z: 14.2, rotation: 2.2, scale: 1.3, collide: 0.4 },
  { model: 'log', x: 6.2, z: 14.4, rotation: 1.3, scale: 1.6, collide: { halfW: 0.35, halfD: 1.0 } },
  // Garden fence south of the east house.
  { model: 'fence_simple', x: 13, z: 4.8, rotation: 0, scale: 1, collide: { halfW: 1.5, halfD: 0.25 } },
  { model: 'fence_simple', x: 16, z: 4.8, rotation: 0, scale: 1, collide: { halfW: 1.5, halfD: 0.25 } },
  { model: 'fence_planks', x: 17.6, z: 6.5, rotation: Math.PI / 2, scale: 1, collide: { halfW: 1.5, halfD: 0.25 } },
  // Large rocks at the river landing.
  { model: 'rock_largeA', x: -2.6, z: -11.6, rotation: 0.8, scale: 1.2, collide: 0.8 },
  { model: 'rock_largeA', x: 2.8, z: -11.9, rotation: 2.3, scale: 1.0, collide: 0.7 },
  // On the river.
  { model: 'canoe', x: 4.2, z: -15.6, y: -0.12, rotation: 1.45, scale: 1.8 },
  { model: 'lily_large', x: -8, z: -16.5, y: -0.17, rotation: 0.4, scale: 1.6 },
  { model: 'lily_small', x: -7.2, z: -17.2, y: -0.17, rotation: 1.9, scale: 1.6 },
  { model: 'lily_large', x: 10.5, z: -18.2, y: -0.17, rotation: 2.8, scale: 1.4, detail: true },
  { model: 'lily_small', x: -14, z: -18.8, y: -0.17, rotation: 0.2, scale: 1.5, detail: true },
];

// Frame: trees on the far river bank and along the east and west edges (outside the walkable area).
// None on the south side: the camera looks north from there. Since Phase 34 the boundary planting (`surroundings`)
// closes the south and the sides outside the first view, for the orbit camera.
const rand = seeded(1601);
const FRAME_TREES: NatureModel[] = ['tree_palmTall', 'tree_default', 'tree_palmBend', 'tree_oak', 'tree_fat'];
for (let i = 0; i < 16; i += 1) {
  const x = -30 + i * 4 + rand() * 2;
  decor.push({
    model: FRAME_TREES[i % FRAME_TREES.length],
    x: round(x),
    z: round(-24 - rand() * 4),
    rotation: round(rand() * 6.28),
    scale: round(1.4 + rand() * 0.5),
    detail: i % 2 === 1,
  });
}
for (const side of [-1, 1]) {
  for (let i = 0; i < 6; i += 1) {
    decor.push({
      model: FRAME_TREES[(i + (side > 0 ? 2 : 0)) % FRAME_TREES.length],
      x: round(side * (22 + rand() * 4)),
      z: round(-9 + i * 5.5 + rand() * 2),
      rotation: round(rand() * 6.28),
      scale: round(1.3 + rand() * 0.5),
      detail: i % 2 === 1,
    });
  }
}
// Small details scattered on the grass (lite tier leaves them out). Kept off the plaza and paths.
const DETAILS: NatureModel[] = [
  'grass',
  'grass_large',
  'flower_redA',
  'flower_yellowA',
  'flower_purpleA',
  'rock_smallA',
  'stone_smallA',
  'plant_flatTall',
];
let placed = 0;
for (let tries = 0; placed < 70 && tries < 600; tries += 1) {
  const x = -19 + rand() * 38;
  const z = -11 + rand() * 30;
  const dPlaza = Math.hypot(x - PLAZA.x, z - PLAZA.z);
  if (dPlaza < STAND_RING + 2.2) continue; // plaza and stands
  if (Math.abs(x) < 2 && z > 7) continue; // entrance path
  if (houses.some((h) => Math.hypot(x - h.x, z - h.z) < 5)) continue;
  decor.push({
    model: DETAILS[placed % DETAILS.length],
    x: round(x),
    z: round(z),
    rotation: round(rand() * 6.28),
    scale: round(0.8 + rand() * 0.5),
    detail: true,
  });
  placed += 1;
}

export const SUMATERA_SELATAN_SCENE: SceneDefinition = {
  slug: 'sumatera-selatan',
  provinsiKode: '16',
  nama: 'Sumatera Selatan',
  assets: {
    nature: '/jelajah/assets/v1/nature.glb',
  },
  modelScale: 3,
  ground: { width: 160, depth: 160 },
  river: { north: -21, south: -14, bank: 1.8 },
  plaza: PLAZA,
  centrepiece: { x: PLAZA.x, z: PLAZA.z, rotation: 0, size: 3.6, postHeight: 2.3, roofHeight: 1.9, game: 'congklak' },
  paths: [
    { from: [0, 45], to: [0, PLAZA.z + PLAZA.radius - 0.5], width: 2.6 },
    { from: [0, PLAZA.z - PLAZA.radius + 0.5], to: [0, -12.6], width: 2.2 },
    { from: [-PLAZA.radius + 0.5, -1], to: [-11.5, -3.8], width: 2 },
    { from: [PLAZA.radius - 0.5, -1], to: [11.5, -3.8], width: 2 },
    { from: [-4.5, PLAZA.z + 4.5], to: [-11.4, 8.6], width: 1.8 },
  ],
  // Phase 39: the "Warung Dapur Rasa" (opens /main/dapur-rasa with this province), appended after everything else.
  gameSpots: [
    { x: 8.6, z: 5.2, rotation: -Math.PI / 2, size: 3, postHeight: 2.2, roofHeight: 0, style: 'warung', game: 'dapur-rasa' },
    // Phase 40: the Lapangan Galasin (flat chalk court; the spot was searched and is validated in tests/jelajah/court-spots.test.ts)
    { x: -8.5, z: 13, rotation: 0, size: 2.6, postHeight: 0, roofHeight: 0, style: 'lapangan', game: 'galasin' },
    // Phase 41: the Lapangan Engklek (flat chalk court; searched and validated in tests/jelajah/engklek-spots.test.ts)
    { x: -2.8, z: 13.7, rotation: 0, size: 1.1, postHeight: 0, roofHeight: 0, style: 'engklek', game: 'engklek' },
  ],
  spawn: { x: 0, z: 15, rotation: Math.PI },
  walkable: { minX: -19.5, maxX: 19.5, minZ: -12.2, maxZ: 17 },
  houses,
  stands,
  decor,
  // Phase 34: a hedge and two tree rows all around except the river side, low hills from the east round to the west.
  // Phase 35: the village gate in the style of the houses, where the entrance path leaves the village through the southern
  // boundary (behind the first-view camera: it shows when the camera turns round).
  gate: { x: 0, z: 32.5, rotation: Math.PI, style: 'rumah-limas' },
  surroundings: {
    boundary: {
      seed: 1634,
      shrubs: ['plant_bushLarge', 'plant_bush', 'plant_bushLarge', 'crops_bambooStageA'],
      trees: ['tree_palmTall', 'tree_default', 'tree_oak', 'tree_palmBend', 'tree_fat'],
      open: ['north'],
    },
    hills: { color: '#A6B07A', sectors: [[55, 305]], every: 22, radius: [60, 76], size: [13, 21] },
  },
  colors: {
    background: '#EAD3B0',
    grass: '#A3B46A',
    farGrass: '#93A55F',
    plaza: '#DCC197',
    path: '#CFB083',
    bank: '#E2C99C',
    water: '#6FA6AA',
    waterDeep: '#4F8C96',
    ambient: '#FFE9D0',
    sun: '#FFD4A3',
    houseWall: '#946039',
    housePost: '#5E3B25',
    houseFloor: '#734A2E',
    houseRoof: '#7E4330',
    houseTrim: '#C99A2E',
    standPost: '#8A5A3B',
    standRoof: '#B4553A',
    standCounter: '#D2AC78',
    materials: {
      leafsGreen: '#6F9A4B',
      leafsDark: '#587E3C',
      leafsFall: '#C98A3E',
      grass: '#86A652',
      woodBark: '#8A5A3B',
      woodBarkDark: '#6C4429',
      wood: '#A9764A',
      woodDark: '#714A2E',
      woodInner: '#D8B07C',
      dirt: '#A98A5E',
      stone: '#ADA79C',
      stoneDark: '#8A847B',
      colorRed: '#C8553D',
      colorYellow: '#E5B028',
      colorPurple: '#9D7BB0',
    },
  },
};
