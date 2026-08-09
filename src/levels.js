/**
 * Levels.
 *
 * Terrain is described as a list of primitives rather than an ASCII map so the
 * geometry stays readable and diagonals are exact. Every level pairs a limited
 * inventory with one objective, which is what turns the simulation into a game
 * instead of a sandbox toy.
 */

import { SAND, WATER, OIL, FIRE, ACID, LAVA, STONE, WOOD, WALL } from "./materials.js";

export const WORLD_W = 400;
export const WORLD_H = 250;

/** Goal kinds. */
export const GOAL_FILL = "fill"; // get `amount` cells of `mat` into the zone
export const GOAL_PURGE = "purge"; // reduce `mat` to at most `remaining` cells

const border = [
  { rect: [0, 0, 4, WORLD_H] },
  { rect: [WORLD_W - 4, 0, 4, WORLD_H] },
  { rect: [0, WORLD_H - 4, WORLD_W, 4] },
];

export const LEVELS = [
  {
    name: "First Pour",
    brief: "Pour sand through the funnel and fill the basin.",
    hint: "Drag on the canvas to pour. Bigger brush, faster fill.",
    build: [
      ...border,
      // Funnel walls converging on a narrow chute.
      { line: [100, 90, 190, 140, 5] },
      { line: [300, 90, 210, 140, 5] },
      { rect: [186, 138, 5, 44] },
      { rect: [209, 138, 5, 44] },
      // Catch basin.
      { rect: [120, 180, 5, 66] },
      { rect: [275, 180, 5, 66] },
    ],
    goalZone: { x0: 125, y0: 198, x1: 275, y1: 246 },
    goal: { type: GOAL_FILL, mat: SAND, amount: 2200 },
    inventory: [{ mat: SAND, count: 7000 }],
  },
  {
    name: "Waterworks",
    brief: "Run water down the cascade into the reservoir.",
    hint: "Pour on the upper slope — the ramps do the routing for you.",
    build: [
      ...border,
      // Sloped ramps, not flat ledges: a flat shelf lets water run off both
      // ends and miss the reservoir entirely. Each ramp tips the flow toward
      // the next one, and the last drops directly over the opening.
      //
      // The slope has to be steep enough (~1:2.5) that water drains downhill
      // faster than it spreads sideways, and each ramp is anchored into a side
      // wall so nothing escapes over its high end.
      { line: [4, 60, 250, 158, 5] },
      { line: [396, 120, 200, 198, 5] },
      // Reservoir, opening spans x 150..262 so the second ramp empties into it.
      { rect: [145, 200, 5, 46] },
      { rect: [262, 200, 5, 46] },
    ],
    goalZone: { x0: 150, y0: 210, x1: 262, y1: 246 },
    goal: { type: GOAL_FILL, mat: WATER, amount: 2000 },
    inventory: [{ mat: WATER, count: 7000 }],
  },
  {
    name: "Burn It Down",
    brief: "Destroy the wood pillar.",
    hint: "Oil carries flame. Soak it first, then light the top.",
    build: [
      ...border,
      { rect: [180, 150, 34, 96], mat: WOOD },
      // Stone shoulders either side, far enough out that they catch runoff
      // without shielding the pillar from anything poured over it.
      { rect: [110, 226, 60, 4], mat: STONE },
      { rect: [224, 226, 60, 4], mat: STONE },
    ],
    goalZone: null,
    goal: { type: GOAL_PURGE, mat: WOOD, remaining: 120 },
    inventory: [
      { mat: OIL, count: 2600 },
      { mat: FIRE, count: 600 },
    ],
  },
  {
    name: "Etch",
    brief: "Get the trapped water down into the basin.",
    hint: "Acid is heavier than water — it sinks through and eats the stone.",
    build: [
      ...border,
      // Reservoir holding the water, floored by a stone slab.
      { rect: [56, 92, 5, 68] },
      { rect: [339, 92, 5, 68] },
      { rect: [60, 140, 280, 20], mat: STONE },
      { rect: [61, 100, 278, 40], mat: WATER },
      // Basin underneath.
      { rect: [145, 192, 5, 54] },
      { rect: [252, 192, 5, 54] },
    ],
    goalZone: { x0: 150, y0: 200, x1: 252, y1: 246 },
    goal: { type: GOAL_FILL, mat: WATER, amount: 1400 },
    inventory: [{ mat: ACID, count: 1100 }],
  },
  {
    name: "Quench",
    brief: "Cap the lava pool under a crust of stone.",
    hint: "Water flashes to steam on contact and freezes lava where it touches.",
    build: [
      ...border,
      { rect: [80, 150, 5, 96] },
      { rect: [315, 150, 5, 96] },
      { rect: [85, 200, 230, 46], mat: LAVA },
    ],
    // Quenched lava becomes static stone, which seals whatever is beneath it,
    // so only the exposed surface can ever freeze — the pool is 230 wide and
    // one row is the ceiling. The objective is therefore coverage: crust over
    // ~87% of the surface, which means working the corners against the walls
    // rather than dumping everything down the middle.
    goalZone: { x0: 85, y0: 194, x1: 315, y1: 246 },
    goal: { type: GOAL_FILL, mat: STONE, amount: 200 },
    inventory: [{ mat: WATER, count: 5500 }],
  },
  {
    name: "Sandbox",
    brief: "No objective. Every material, unlimited.",
    hint: "Try dropping water onto lava, or acid onto stone.",
    build: [
      ...border,
      { rect: [60, 190, 120, 5] },
      { rect: [220, 190, 120, 5] },
      { rect: [160, 120, 80, 5] },
    ],
    goalZone: null,
    goal: null,
    inventory: null, // unlimited
  },
];

/**
 * Stamp a level's terrain into the world.
 * @param {import("./simulation.js").Simulation} sim
 * @param {typeof LEVELS[number]} level
 */
export function buildLevel(sim, level) {
  sim.clear();
  for (const shape of level.build) {
    const mat = shape.mat === undefined ? WALL : shape.mat;
    if (shape.rect) {
      const [x, y, w, h] = shape.rect;
      fillRect(sim, x, y, w, h, mat);
    } else if (shape.line) {
      const [x1, y1, x2, y2, thickness] = shape.line;
      fillLine(sim, x1, y1, x2, y2, thickness, mat);
    }
  }
  sim.pending.fill(1); // everything simulates on the first frame
}

function fillRect(sim, x, y, w, h, mat) {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      if (sim.inBounds(i, j)) sim.set(i, j, mat);
    }
  }
}

/** Bresenham with a square brush, for diagonal walls. */
function fillLine(sim, x1, y1, x2, y2, thickness, mat) {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1;
  const sy = y1 < y2 ? 1 : -1;
  let err = dx - dy;
  let x = x1;
  let y = y1;
  const r = Math.max(0, (thickness / 2) | 0);

  for (;;) {
    for (let j = y - r; j <= y + r; j++) {
      for (let i = x - r; i <= x + r; i++) {
        if (sim.inBounds(i, j)) sim.set(i, j, mat);
      }
    }
    if (x === x2 && y === y2) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * Evaluate a level goal.
 * @returns {{done:boolean, current:number, target:number, label:string}|null}
 */
export function checkGoal(sim, level) {
  const goal = level.goal;
  if (!goal) return null;

  if (goal.type === GOAL_FILL) {
    const z = level.goalZone;
    const current = sim.countIn(goal.mat, z.x0, z.y0, z.x1, z.y1);
    return {
      done: current >= goal.amount,
      current: Math.min(current, goal.amount),
      target: goal.amount,
      label: "Filled",
    };
  }

  // Purge: progress counts downward, so report it as "removed of total".
  const left = sim.count(goal.mat);
  const total = level.purgeTotal || left;
  const removed = Math.max(0, total - left);
  const target = Math.max(1, total - goal.remaining);
  return {
    done: left <= goal.remaining,
    current: Math.min(removed, target),
    target,
    label: "Cleared",
  };
}
