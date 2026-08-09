/**
 * DOM layer. Owns the palette, level chips, objective readout and overlay,
 * and reports user intent back to main.js through callbacks — nothing here
 * touches the simulation directly.
 */

import { MATERIALS, PALETTE, EMPTY } from "./materials.js";
import { LEVELS } from "./levels.js";

const $ = (id) => document.getElementById(id);

export class UI {
  /**
   * @param {{
   *   onSelectMaterial: (mat:number) => void,
   *   onSelectLevel: (index:number) => void,
   *   onBrush: (size:number) => void,
   *   onReset: () => void,
   *   onPause: (paused:boolean) => void,
   *   onNext: () => void,
   * }} handlers
   */
  constructor(handlers) {
    this.handlers = handlers;
    this.swatches = new Map();
    this.chips = [];
    this.completed = new Set();

    this.buildPalette();
    this.buildLevels();
    this.bindTools();
  }

  buildPalette() {
    const root = $("palette");
    for (const mat of PALETTE) {
      const def = MATERIALS[mat];
      const btn = document.createElement("button");
      btn.className = "swatch";
      btn.type = "button";

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background =
        mat === EMPTY
          ? "repeating-linear-gradient(45deg,#2a2d36 0 4px,#191b22 4px 8px)"
          : `rgb(${def.color.join(",")})`;

      const name = document.createElement("span");
      name.textContent = mat === EMPTY ? "Erase" : def.name;

      const count = document.createElement("span");
      count.className = "count";

      btn.append(dot, name, count);
      btn.addEventListener("click", () => this.handlers.onSelectMaterial(mat));

      root.appendChild(btn);
      this.swatches.set(mat, { btn, count });
    }
  }

  buildLevels() {
    const root = $("levels");
    LEVELS.forEach((level, i) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      chip.type = "button";
      chip.textContent = level.name;
      chip.addEventListener("click", () => this.handlers.onSelectLevel(i));
      root.appendChild(chip);
      this.chips.push(chip);
    });
  }

  bindTools() {
    const brush = $("brush");
    const brushValue = $("brush-value");
    brush.addEventListener("input", () => {
      brushValue.value = brush.value;
      this.handlers.onBrush(Number(brush.value));
    });
    brushValue.value = brush.value;

    $("btn-reset").addEventListener("click", () => this.handlers.onReset());
    $("btn-replay").addEventListener("click", () => this.handlers.onReset());
    $("btn-next").addEventListener("click", () => this.handlers.onNext());

    const pause = $("btn-pause");
    pause.addEventListener("click", () => {
      const next = pause.getAttribute("aria-pressed") !== "true";
      pause.setAttribute("aria-pressed", String(next));
      pause.textContent = next ? "Resume" : "Pause";
      this.handlers.onPause(next);
    });

    // Keyboard: 1-9 pick materials, space pauses, R resets.
    window.addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const n = Number(e.key);
      if (n >= 1 && n <= PALETTE.length) {
        this.handlers.onSelectMaterial(PALETTE[n - 1]);
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        pause.click();
      } else if (e.key.toLowerCase() === "r") {
        this.handlers.onReset();
      }
    });
  }

  /** @param {typeof LEVELS[number]} level */
  showLevel(level, index) {
    $("level-name").textContent = level.name;
    $("level-brief").textContent = level.brief;
    $("hint").textContent = level.hint;
    this.chips.forEach((chip, i) => {
      chip.classList.toggle("is-active", i === index);
      chip.classList.toggle("is-done", this.completed.has(i));
    });
    $("progress-wrap").classList.toggle("is-hidden", !level.goal);
    this.hideOverlay();
  }

  /**
   * @param {Map<number, number>|null} inventory Remaining cells per material,
   *   or null for unlimited.
   * @param {number} selected
   */
  showInventory(inventory, selected) {
    for (const [mat, { btn, count }] of this.swatches) {
      const unlimited = inventory === null || mat === EMPTY;
      const left = unlimited ? Infinity : inventory.get(mat) ?? 0;
      const available = unlimited || left > 0;

      btn.classList.toggle("is-active", mat === selected);
      btn.disabled = !available && mat !== EMPTY;
      if (!inventory || unlimited) {
        count.textContent = "";
      } else {
        count.textContent = left > 0 ? String(left) : "empty";
      }
    }
  }

  /** @param {{done:boolean,current:number,target:number,label:string}|null} progress */
  showProgress(progress) {
    if (!progress) return;
    $("progress-label").textContent = progress.label;
    $("progress-value").textContent = `${progress.current} / ${progress.target}`;
    const pct = Math.max(0, Math.min(100, (progress.current / progress.target) * 100));
    $("progress-fill").style.width = pct + "%";
  }

  showStats(fps, cells, chunks) {
    $("stat-fps").textContent = String(fps);
    $("stat-cells").textContent = cells.toLocaleString();
    $("stat-chunks").textContent = String(chunks);
  }

  /** @param {boolean} isLast */
  showWin(levelIndex, isLast) {
    this.completed.add(levelIndex);
    this.chips[levelIndex].classList.add("is-done");
    $("overlay-title").textContent = isLast ? "Solved" : "Level complete";
    $("overlay-body").textContent = isLast
      ? "That's the last objective. The sandbox has every material, unlimited."
      : "Objective met.";
    $("btn-next").textContent = isLast ? "Open sandbox" : "Next level";
    $("overlay").classList.remove("hidden");
  }

  hideOverlay() {
    $("overlay").classList.add("hidden");
  }
}
