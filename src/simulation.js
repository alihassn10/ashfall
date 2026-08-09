/**
 * Cellular-automata material simulation.
 *
 * The world is three flat typed arrays rather than an array of cell objects:
 * at 400x250 that is 100,000 cells a frame, and per-cell objects would mean
 * 100k pointer chases plus garbage every frame. Flat arrays keep the whole
 * world in a few contiguous buffers.
 *
 * The other half of the budget is saved by not simulating still cells. The
 * world is divided into chunks; a chunk is only stepped if something inside it
 * (or on its border) moved last frame. A settled pile of sand costs nothing.
 */

import {
  MATERIALS,
  EMPTY,
  WATER,
  FIRE,
  SMOKE,
  STEAM,
  STONE,
  ACID,
  LAVA,
  PHASE_STATIC,
  PHASE_POWDER,
  PHASE_LIQUID,
  PHASE_GAS,
  PHASE_NONE,
} from "./materials.js";

export const CHUNK = 16;

export class Simulation {
  /**
   * @param {number} width  World width in cells.
   * @param {number} height World height in cells.
   */
  constructor(width, height) {
    this.width = width;
    this.height = height;

    const n = width * height;
    /** Material index per cell. */
    this.cells = new Uint8Array(n);
    /** Remaining life for gases/fire; unused for everything else. */
    this.life = new Uint8Array(n);
    /** Per-cell colour jitter, fixed at spawn so cells don't shimmer. */
    this.tint = new Uint8Array(n);
    /** Frame stamp of the last move, so a cell can't be stepped twice. */
    this.stamp = new Uint8Array(n);

    this.chunksX = Math.ceil(width / CHUNK);
    this.chunksY = Math.ceil(height / CHUNK);
    const c = this.chunksX * this.chunksY;
    /** Chunks to simulate this frame. */
    this.active = new Uint8Array(c);
    /** Chunks to simulate next frame, accumulated as cells move. */
    this.pending = new Uint8Array(c);

    this.frame = 1;
    this.activeCells = 0;
    this.rng = 1;
  }

  /** xorshift — Math.random() is called millions of times a frame otherwise. */
  random() {
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng / 4294967296;
  }

  idx(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  get(x, y) {
    if (!this.inBounds(x, y)) return -1; // out of world reads as solid
    return this.cells[y * this.width + x];
  }

  /**
   * Mark the chunk containing (x, y) — plus any neighbour whose border the
   * cell sits against — as needing simulation next frame. Without the border
   * check, a cell falling out of a chunk would never wake the chunk below it.
   */
  wake(x, y) {
    const cx = (x / CHUNK) | 0;
    const cy = (y / CHUNK) | 0;
    const cw = this.chunksX;
    const ch = this.chunksY;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        // Only wake a diagonal/orthogonal neighbour if we're on that edge.
        if (dx === -1 && x % CHUNK !== 0) continue;
        if (dx === 1 && x % CHUNK !== CHUNK - 1) continue;
        if (dy === -1 && y % CHUNK !== 0) continue;
        if (dy === 1 && y % CHUNK !== CHUNK - 1) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= cw || ny < 0 || ny >= ch) continue;
        this.pending[ny * cw + nx] = 1;
      }
    }
  }

  /** Write a cell and wake the neighbourhood. */
  set(x, y, mat) {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.cells[i] = mat;
    this.life[i] = MATERIALS[mat].life;
    this.tint[i] = (this.random() * 255) | 0;
    this.wake(x, y);
  }

  /** Swap two cells and stamp both so neither moves again this frame. */
  swap(x1, y1, x2, y2) {
    const a = y1 * this.width + x1;
    const b = y2 * this.width + x2;

    const cell = this.cells[a];
    this.cells[a] = this.cells[b];
    this.cells[b] = cell;

    const life = this.life[a];
    this.life[a] = this.life[b];
    this.life[b] = life;

    const tint = this.tint[a];
    this.tint[a] = this.tint[b];
    this.tint[b] = tint;

    this.stamp[a] = this.frame;
    this.stamp[b] = this.frame;

    this.wake(x1, y1);
    this.wake(x2, y2);
  }

  clear(mat = EMPTY) {
    this.cells.fill(mat);
    this.life.fill(0);
    this.stamp.fill(0);
    for (let i = 0; i < this.tint.length; i++) {
      this.tint[i] = (this.random() * 255) | 0;
    }
    this.pending.fill(1);
  }

  /** Paint a filled circle — the player's brush and the level loader share it. */
  paint(cx, cy, radius, mat, limit = Infinity) {
    let placed = 0;
    const r2 = radius * radius;
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (!this.inBounds(x, y)) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > r2) continue;
        const i = y * this.width + x;
        if (this.cells[i] === mat) continue;
        // Never let the brush chew through level geometry.
        if (MATERIALS[this.cells[i]].density === 9999) continue;
        if (placed >= limit) return placed;
        this.set(x, y, mat);
        placed++;
      }
    }
    return placed;
  }

  /** Advance the world one step. */
  step() {
    // Cycle the frame stamp, skipping 0 so a cleared array never matches.
    this.frame = (this.frame + 1) & 0xff;
    if (this.frame === 0) {
      this.frame = 1;
      this.stamp.fill(0);
    }

    // Last frame's pending set becomes this frame's work list.
    const active = this.pending;
    this.pending = this.active;
    this.active = active;
    this.pending.fill(0);

    this.activeCells = 0;
    const { width, chunksX, chunksY } = this;

    // Bottom-up so falling cells cascade in a single pass. Alternating the
    // horizontal direction each frame cancels out the bias a fixed scan
    // order would otherwise give to one side of every pile.
    const flip = (this.frame & 1) === 0;

    for (let cy = chunksY - 1; cy >= 0; cy--) {
      for (let k = 0; k < chunksX; k++) {
        const cx = flip ? chunksX - 1 - k : k;
        if (!this.active[cy * chunksX + cx]) continue;

        const x0 = cx * CHUNK;
        const y0 = cy * CHUNK;
        const x1 = Math.min(x0 + CHUNK, width);
        const y1 = Math.min(y0 + CHUNK, this.height);

        for (let y = y1 - 1; y >= y0; y--) {
          for (let j = x0; j < x1; j++) {
            const x = flip ? x1 - 1 - (j - x0) : j;
            const i = y * width + x;
            const mat = this.cells[i];
            if (mat === EMPTY) continue;
            if (this.stamp[i] === this.frame) continue;
            this.activeCells++;
            this.update(x, y, i, mat);
          }
        }
      }
    }
  }

  update(x, y, i, mat) {
    const def = MATERIALS[mat];

    // Reactions run first: a burning cell should ignite its neighbour even if
    // it is also about to move.
    if (mat === FIRE) {
      if (this.updateFire(x, y, i)) return;
    } else if (mat === LAVA) {
      this.updateLava(x, y);
    } else if (mat === ACID) {
      if (this.updateAcid(x, y, i)) return;
    }

    switch (def.phase) {
      case PHASE_POWDER:
        this.movePowder(x, y, def);
        break;
      case PHASE_LIQUID:
        this.moveLiquid(x, y, def);
        break;
      case PHASE_GAS:
        this.moveGas(x, y, i, def, mat);
        break;
      case PHASE_STATIC:
      case PHASE_NONE:
      default:
        break;
    }
  }

  /** True if the cell at (x, y) can be displaced by something of `density`. */
  canDisplace(x, y, density) {
    if (!this.inBounds(x, y)) return false;
    const other = this.cells[y * this.width + x];
    if (other === EMPTY) return true;
    const od = MATERIALS[other];
    if (od.phase === PHASE_STATIC || od.phase === PHASE_POWDER) return false;
    return od.density < density;
  }

  movePowder(x, y, def) {
    const d = def.density;
    if (this.canDisplace(x, y + 1, d)) {
      this.swap(x, y, x, y + 1);
      return;
    }
    // Angle of repose: try both diagonals, order randomised so piles stay even.
    const dir = this.random() < 0.5 ? -1 : 1;
    if (this.canDisplace(x + dir, y + 1, d)) {
      this.swap(x, y, x + dir, y + 1);
    } else if (this.canDisplace(x - dir, y + 1, d)) {
      this.swap(x, y, x - dir, y + 1);
    }
  }

  moveLiquid(x, y, def) {
    const d = def.density;
    if (this.canDisplace(x, y + 1, d)) {
      this.swap(x, y, x, y + 1);
      return;
    }
    const dir = this.random() < 0.5 ? -1 : 1;
    if (this.canDisplace(x + dir, y + 1, d)) {
      this.swap(x, y, x + dir, y + 1);
      return;
    }
    if (this.canDisplace(x - dir, y + 1, d)) {
      this.swap(x, y, x - dir, y + 1);
      return;
    }
    // Nothing below: run sideways to the furthest reachable cell so pools
    // level out in a few frames instead of creeping one cell at a time.
    let best = 0;
    for (let s = 1; s <= def.disperse; s++) {
      if (!this.canDisplace(x + dir * s, y, d)) break;
      best = s;
      // Prefer falling the moment a gap opens up beneath the run.
      if (this.canDisplace(x + dir * s, y + 1, d)) break;
    }
    if (best > 0) {
      this.swap(x, y, x + dir * best, y);
      return;
    }
    for (let s = 1; s <= def.disperse; s++) {
      if (!this.canDisplace(x - dir * s, y, d)) break;
      best = s;
      if (this.canDisplace(x - dir * s, y + 1, d)) break;
    }
    if (best > 0) this.swap(x, y, x - dir * best, y);
  }

  moveGas(x, y, i, def, mat) {
    // Gases expire. Steam that has cooled long enough falls back as water.
    if (def.life > 0) {
      const left = this.life[i];
      if (left <= 1) {
        if (mat === STEAM && this.random() < 0.7) {
          this.set(x, y, WATER);
        } else {
          this.set(x, y, EMPTY);
        }
        return;
      }
      this.life[i] = left - 1;
      this.wake(x, y);
    }

    const d = def.density;
    if (this.canDisplace(x, y - 1, d)) {
      this.swap(x, y, x, y - 1);
      return;
    }
    const dir = this.random() < 0.5 ? -1 : 1;
    if (this.canDisplace(x + dir, y - 1, d)) {
      this.swap(x, y, x + dir, y - 1);
      return;
    }
    if (this.canDisplace(x + dir, y, d)) {
      this.swap(x, y, x + dir, y);
    }
  }

  /** @returns {boolean} true if the fire consumed itself this frame. */
  updateFire(x, y, i) {
    const left = this.life[i];
    if (left <= 1) {
      this.set(x, y, this.random() < 0.6 ? SMOKE : EMPTY);
      return true;
    }
    this.life[i] = left - 1;
    this.wake(x, y);

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const n = this.cells[ny * this.width + nx];
        if (n === EMPTY) continue;

        if (n === WATER) {
          // Doused: the water flashes off and takes the flame with it.
          this.set(nx, ny, STEAM);
          this.set(x, y, SMOKE);
          return true;
        }
        if (MATERIALS[n].flammable && this.random() < 0.14) {
          this.set(nx, ny, FIRE);
        }
      }
    }
    return false;
  }

  updateLava(x, y) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (!this.inBounds(nx, ny)) continue;
        const n = this.cells[ny * this.width + nx];
        if (n === EMPTY) continue;

        if (n === WATER) {
          // Quenched lava freezes into stone.
          this.set(nx, ny, STEAM);
          this.set(x, y, STONE);
          return;
        }
        if (MATERIALS[n].flammable && this.random() < 0.3) {
          this.set(nx, ny, FIRE);
        }
      }
    }
  }

  /** @returns {boolean} true if the acid was spent dissolving something. */
  updateAcid(x, y, i) {
    // Only the four orthogonal neighbours, so acid eats down through a wall
    // rather than fanning out along its face.
    const dirs = [
      [0, 1],
      [-1, 0],
      [1, 0],
      [0, -1],
    ];
    for (let k = 0; k < dirs.length; k++) {
      const nx = x + dirs[k][0];
      const ny = y + dirs[k][1];
      if (!this.inBounds(nx, ny)) continue;
      const n = this.cells[ny * this.width + nx];
      if (n === EMPTY || n === ACID) continue;
      const chance = MATERIALS[n].corrodible;
      if (chance > 0 && this.random() < chance * 0.25) {
        this.set(nx, ny, EMPTY);
        // Acid is used up doing it, so a small pool can't eat a whole level.
        if (this.random() < 0.55) {
          this.set(x, y, EMPTY);
          return true;
        }
      }
    }
    return false;
  }

  /** Count cells of a material inside a rectangle. Used for level goals. */
  countIn(mat, x0, y0, x1, y1) {
    let n = 0;
    for (let y = y0; y < y1; y++) {
      if (y < 0 || y >= this.height) continue;
      const row = y * this.width;
      for (let x = x0; x < x1; x++) {
        if (x < 0 || x >= this.width) continue;
        if (this.cells[row + x] === mat) n++;
      }
    }
    return n;
  }

  /** Count cells of a material in the whole world. */
  count(mat) {
    let n = 0;
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] === mat) n++;
    }
    return n;
  }
}
