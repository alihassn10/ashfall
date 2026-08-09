/**
 * Renderer.
 *
 * Drawing 100,000 cells with fillRect would mean 100,000 draw calls a frame.
 * Instead the world is written straight into an ImageData pixel buffer as
 * 32-bit integers — one write per cell, one putImageData per frame — and that
 * cell-sized canvas is then scaled up with smoothing off for crisp pixels.
 */

import { MATERIALS, EMPTY, FIRE, FIRE_HOT, FIRE_COLD } from "./materials.js";

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas Display canvas, sized in CSS pixels.
   * @param {number} width  World width in cells.
   * @param {number} height World height in cells.
   */
  constructor(canvas, width, height) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.width = width;
    this.height = height;

    // Off-screen buffer at exactly one pixel per cell.
    this.buffer = document.createElement("canvas");
    this.buffer.width = width;
    this.buffer.height = height;
    this.bufferCtx = this.buffer.getContext("2d", { alpha: false });
    this.imageData = this.bufferCtx.createImageData(width, height);
    this.pixels = new Uint32Array(this.imageData.data.buffer);

    this.background = 0xff17181d; // ABGR

    // Colour lookup: 256 shades per material, resolved once at construction so
    // the hot loop is a single array read instead of per-cell arithmetic.
    this.palette = new Uint32Array(MATERIALS.length * 256);
    for (let m = 0; m < MATERIALS.length; m++) {
      const def = MATERIALS[m];
      for (let t = 0; t < 256; t++) {
        // Map tint 0..255 onto -vary..+vary.
        const shift = def.vary === 0 ? 0 : ((t / 255) * 2 - 1) * def.vary;
        const r = clamp8(def.color[0] + shift);
        const g = clamp8(def.color[1] + shift);
        const b = clamp8(def.color[2] + shift);
        this.palette[m * 256 + t] = pack(r, g, b);
      }
    }

    // Fire is coloured by remaining life rather than by tint.
    this.fireRamp = new Uint32Array(256);
    for (let l = 0; l < 256; l++) {
      const t = Math.min(1, l / MATERIALS[FIRE].life);
      this.fireRamp[l] = pack(
        clamp8(FIRE_COLD[0] + (FIRE_HOT[0] - FIRE_COLD[0]) * t),
        clamp8(FIRE_COLD[1] + (FIRE_HOT[1] - FIRE_COLD[1]) * t),
        clamp8(FIRE_COLD[2] + (FIRE_HOT[2] - FIRE_COLD[2]) * t)
      );
    }

    this.resize();
  }

  /** Match the backing store to the element's CSS size and pixel ratio. */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  /**
   * @param {import("./simulation.js").Simulation} sim
   * @param {{x0:number,y0:number,x1:number,y1:number}|null} goalZone
   */
  draw(sim, goalZone) {
    const { cells, life } = sim;
    const px = this.pixels;
    const palette = this.palette;
    const bg = this.background;

    for (let i = 0; i < cells.length; i++) {
      const mat = cells[i];
      if (mat === EMPTY) {
        px[i] = bg;
      } else if (mat === FIRE) {
        px[i] = this.fireRamp[life[i]];
      } else {
        px[i] = palette[(mat << 8) | sim.tint[i]];
      }
    }

    this.bufferCtx.putImageData(this.imageData, 0, 0);

    const ctx = this.ctx;
    ctx.fillStyle = "#17181d";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.buffer, 0, 0, this.canvas.width, this.canvas.height);

    if (goalZone) this.drawGoalZone(goalZone);
  }

  drawGoalZone(zone) {
    const ctx = this.ctx;
    const sx = this.canvas.width / this.width;
    const sy = this.canvas.height / this.height;
    const x = zone.x0 * sx;
    const y = zone.y0 * sy;
    const w = (zone.x1 - zone.x0) * sx;
    const h = (zone.y1 - zone.y0) * sy;

    ctx.save();
    ctx.strokeStyle = "rgba(120, 240, 190, 0.85)";
    ctx.lineWidth = Math.max(1, 2 * (window.devicePixelRatio || 1));
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  /** Convert a pointer position in CSS pixels to world cell coordinates. */
  toCell(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * this.width;
    const y = ((clientY - rect.top) / rect.height) * this.height;
    return { x: Math.floor(x), y: Math.floor(y) };
  }
}

function clamp8(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

/** Pack to the little-endian ABGR word an ImageData Uint32 view expects. */
function pack(r, g, b) {
  return (255 << 24) | (b << 16) | (g << 8) | r;
}
