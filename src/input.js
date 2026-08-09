/**
 * Pointer input.
 *
 * Pointer Events cover mouse, touch and stylus with one code path. Positions
 * are interpolated between frames because a fast drag reports maybe 60 samples
 * a second while moving hundreds of pixels — without joining them the brush
 * lays down a dotted line instead of a stroke.
 */

export class Input {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import("./renderer.js").Renderer} renderer
   */
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.down = false;
    this.cell = null; // current cell under the pointer
    this.prev = null; // previous cell, for stroke interpolation
    this.hover = null; // cell under the pointer even when not drawing

    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);
    canvas.addEventListener("pointerleave", () => {
      this.hover = null;
    });
    // Stop touch-drag from scrolling the page while drawing.
    canvas.style.touchAction = "none";
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  onDown = (e) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.down = true;
    const c = this.renderer.toCell(e.clientX, e.clientY);
    this.cell = c;
    this.prev = c;
    this.hover = c;
  };

  onMove = (e) => {
    const c = this.renderer.toCell(e.clientX, e.clientY);
    this.hover = c;
    if (this.down) this.cell = c;
  };

  onUp = () => {
    this.down = false;
    this.cell = null;
    this.prev = null;
  };

  /**
   * Yield every cell on the segment from the last sample to the current one.
   * @param {(x:number, y:number) => void} plot
   */
  stroke(plot) {
    if (!this.down || !this.cell) return;
    const from = this.prev || this.cell;
    const to = this.cell;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));

    if (steps === 0) {
      plot(to.x, to.y);
    } else {
      for (let s = 0; s <= steps; s++) {
        plot(
          Math.round(from.x + (dx * s) / steps),
          Math.round(from.y + (dy * s) / steps)
        );
      }
    }
    this.prev = to;
  }
}
