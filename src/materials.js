/**
 * Material definitions.
 *
 * Every cell in the world is a single byte: an index into MATERIALS. Behaviour
 * is driven by `phase` (how it moves) and `density` (what it can sink through),
 * so the simulation never branches on a material name — adding a new material
 * is a matter of adding a row here.
 */

export const EMPTY = 0;
export const SAND = 1;
export const WATER = 2;
export const OIL = 3;
export const FIRE = 4;
export const SMOKE = 5;
export const STEAM = 6;
export const STONE = 7;
export const WOOD = 8;
export const ACID = 9;
export const LAVA = 10;
export const WALL = 11;

export const PHASE_NONE = 0; // air
export const PHASE_STATIC = 1; // never moves on its own
export const PHASE_POWDER = 2; // falls, piles at an angle of repose
export const PHASE_LIQUID = 3; // falls, then spreads to find its level
export const PHASE_GAS = 4; // rises, drifts, expires

/**
 * @typedef {Object} Material
 * @property {string}  name        Label shown in the palette.
 * @property {number}  phase       One of the PHASE_* constants.
 * @property {number}  density     Heavier sinks through lighter. Air is 0.
 * @property {number[]} color      Base RGB.
 * @property {number}  vary        Per-cell brightness jitter, 0 disables.
 * @property {number}  disperse    Liquids: max lateral cells scanned per step.
 * @property {number}  life        Gases/fire: frames to live. 0 = eternal.
 * @property {boolean} flammable   Can be ignited by fire or lava.
 * @property {number}  corrodible  0 = acid-proof, else chance acid eats it.
 * @property {boolean} pickable    Offered in the material palette.
 */

/** @type {Material[]} */
export const MATERIALS = [
  {
    name: "Air",
    phase: PHASE_NONE,
    density: 0,
    color: [0, 0, 0],
    vary: 0,
    disperse: 0,
    life: 0,
    flammable: false,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Sand",
    phase: PHASE_POWDER,
    density: 1600,
    color: [214, 176, 106],
    vary: 26,
    disperse: 0,
    life: 0,
    flammable: false,
    corrodible: 0.28,
    pickable: true,
  },
  {
    name: "Water",
    phase: PHASE_LIQUID,
    density: 1000,
    color: [58, 118, 178],
    vary: 14,
    disperse: 6,
    life: 0,
    flammable: false,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Oil",
    phase: PHASE_LIQUID,
    density: 780,
    color: [92, 66, 40],
    vary: 12,
    disperse: 5,
    life: 0,
    flammable: true,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Fire",
    phase: PHASE_GAS,
    density: 60,
    color: [242, 148, 42],
    vary: 0, // coloured from remaining life instead
    disperse: 0,
    life: 46,
    flammable: false,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Smoke",
    phase: PHASE_GAS,
    density: 120,
    color: [92, 92, 100],
    vary: 18,
    disperse: 0,
    life: 150,
    flammable: false,
    corrodible: 0,
    pickable: false,
  },
  {
    name: "Steam",
    phase: PHASE_GAS,
    density: 90,
    color: [186, 200, 214],
    vary: 16,
    disperse: 0,
    life: 210,
    flammable: false,
    corrodible: 0,
    pickable: false,
  },
  {
    name: "Stone",
    phase: PHASE_STATIC,
    density: 2600,
    color: [110, 110, 122],
    vary: 20,
    disperse: 0,
    life: 0,
    flammable: false,
    corrodible: 0.1,
    pickable: true,
  },
  {
    name: "Wood",
    phase: PHASE_STATIC,
    density: 2000,
    color: [122, 82, 48],
    vary: 18,
    disperse: 0,
    life: 0,
    flammable: true,
    corrodible: 0.16,
    pickable: true,
  },
  {
    name: "Acid",
    phase: PHASE_LIQUID,
    density: 1180,
    color: [138, 220, 74],
    vary: 16,
    disperse: 5,
    life: 0,
    flammable: false,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Lava",
    phase: PHASE_LIQUID,
    density: 2400,
    color: [226, 88, 30],
    vary: 22,
    disperse: 2,
    life: 0,
    flammable: false,
    corrodible: 0,
    pickable: true,
  },
  {
    name: "Wall",
    phase: PHASE_STATIC,
    density: 9999,
    color: [44, 48, 58],
    vary: 6,
    disperse: 0,
    life: 0,
    flammable: false,
    corrodible: 0, // level geometry is indestructible on purpose
    pickable: false,
  },
];

/** Fire is drawn from its remaining life so flames cool as they die. */
export const FIRE_HOT = [255, 236, 130];
export const FIRE_COLD = [198, 52, 18];

/** Materials offered in the palette, in display order. */
export const PALETTE = [SAND, WATER, OIL, ACID, LAVA, FIRE, WOOD, STONE, EMPTY];
