/**
 * Entry point: wires the simulation, renderer, input and UI together and runs
 * the loop.
 *
 * The loop uses a fixed-timestep accumulator so the physics runs at the same
 * rate on a 60Hz laptop and a 144Hz monitor. Without it, materials would fall
 * more than twice as fast on a high-refresh display. The catch-up is capped so
 * that a backgrounded tab returning after ten seconds doesn't try to simulate
 * ten seconds of physics in one frame and lock up.
 */

import { Simulation, CHUNK } from "./simulation.js";
import { Renderer } from "./renderer.js";
import { Input } from "./input.js";
import { UI } from "./ui.js";
import { EMPTY, SAND } from "./materials.js";
import { LEVELS, WORLD_W, WORLD_H, buildLevel, checkGoal } from "./levels.js";

const TICK_MS = 1000 / 60;
const MAX_CATCHUP = 5; // physics steps per frame, ceiling

const canvas = document.getElementById("canvas");
const sim = new Simulation(WORLD_W, WORLD_H);
const renderer = new Renderer(canvas, WORLD_W, WORLD_H);
const input = new Input(canvas, renderer);

const state = {
  levelIndex: 0,
  level: LEVELS[0],
  material: SAND,
  brush: 6,
  paused: false,
  won: false,
  /** @type {Map<number, number>|null} */
  inventory: null,
};

const ui = new UI({
  onSelectMaterial: (mat) => {
    state.material = mat;
    ui.showInventory(state.inventory, state.material);
  },
  onSelectLevel: (i) => loadLevel(i),
  onBrush: (size) => {
    state.brush = size;
  },
  onReset: () => loadLevel(state.levelIndex),
  onPause: (paused) => {
    state.paused = paused;
  },
  onNext: () => loadLevel(Math.min(state.levelIndex + 1, LEVELS.length - 1)),
});

function loadLevel(index) {
  const level = LEVELS[index];
  state.levelIndex = index;
  state.level = level;
  state.won = false;

  buildLevel(sim, level);

  if (level.inventory) {
    state.inventory = new Map(level.inventory.map((e) => [e.mat, e.count]));
    // Default the brush to whatever this level actually hands you.
    state.material = level.inventory[0].mat;
  } else {
    state.inventory = null;
  }

  // Purge goals report progress against the starting amount, so capture it
  // once the terrain is built.
  if (level.goal && level.goal.type === "purge") {
    level.purgeTotal = sim.count(level.goal.mat);
  }

  ui.showLevel(level, index);
  ui.showInventory(state.inventory, state.material);
  ui.showProgress(checkGoal(sim, level));
}

/** Apply the player's brush along this frame's pointer stroke. */
function applyInput() {
  if (state.won) return;

  input.stroke((x, y) => {
    const mat = state.material;

    if (mat === EMPTY) {
      sim.paint(x, y, state.brush, EMPTY);
      return;
    }

    if (state.inventory) {
      const left = state.inventory.get(mat) ?? 0;
      if (left <= 0) return;
      const placed = sim.paint(x, y, state.brush, mat, left);
      if (placed > 0) state.inventory.set(mat, left - placed);
    } else {
      sim.paint(x, y, state.brush, mat);
    }
  });
}

// --- loop ------------------------------------------------------------------

let last = performance.now();
let accumulator = 0;
let fpsAccum = 0;
let fpsFrames = 0;
let goalTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);

  let delta = now - last;
  last = now;
  // A tab that was hidden reports a huge delta; clamp before accumulating.
  if (delta > 250) delta = 250;

  applyInput();

  if (!state.paused) {
    accumulator += delta;
    let steps = 0;
    while (accumulator >= TICK_MS && steps < MAX_CATCHUP) {
      sim.step();
      accumulator -= TICK_MS;
      steps++;
    }
    if (steps === MAX_CATCHUP) accumulator = 0; // give up on the backlog
  }

  renderer.draw(sim, state.level.goal ? state.level.goalZone : null);

  // Goal checks scan the world, so run them a few times a second rather than
  // every frame.
  goalTimer += delta;
  if (goalTimer >= 200) {
    goalTimer = 0;
    const progress = checkGoal(sim, state.level);
    if (progress) {
      ui.showProgress(progress);
      if (progress.done && !state.won) {
        state.won = true;
        ui.showWin(state.levelIndex, state.levelIndex >= LEVELS.length - 2);
      }
    }
    ui.showInventory(state.inventory, state.material);
  }

  fpsAccum += delta;
  fpsFrames++;
  if (fpsAccum >= 500) {
    const fps = Math.round((fpsFrames * 1000) / fpsAccum);
    let awake = 0;
    for (let i = 0; i < sim.active.length; i++) awake += sim.active[i];
    ui.showStats(fps, sim.activeCells, awake);
    fpsAccum = 0;
    fpsFrames = 0;
  }
}

window.addEventListener("resize", () => renderer.resize());

loadLevel(0);
requestAnimationFrame(frame);

// Surface a handle for debugging without polluting module scope.
window.ashfall = { sim, renderer, state, loadLevel, CHUNK };
