<h1 align="center">Ashfall</h1>

<p align="center">
  A falling-sand physics puzzle, written from scratch in vanilla JavaScript on
  the HTML5 Canvas.<br />
  No engine, no framework, no libraries, no build step.
</p>

<p align="center">
  <a href="https://alihassn10.github.io/ashfall/"><b>▶ Play it</b></a>
</p>

---

## What it is

Every pixel is a cell in a cellular automaton. Sand piles at an angle of
repose, water finds its level, oil floats on water and burns, acid sinks
through water to eat the stone underneath, and lava flash-freezes into stone
the instant water touches it.

Five levels wrap that simulation in an objective and a limited inventory, plus
a sandbox with everything unlocked.

| Level | Objective | Teaches |
| ----- | --------- | ------- |
| First Pour | Fill the basin with sand | Angle of repose |
| Waterworks | Cascade water into the reservoir | Liquid dispersion |
| Burn It Down | Destroy the wood pillar | Fire propagation, fuel |
| Etch | Free the trapped water | Density ordering, corrosion |
| Quench | Cap the lava under stone | Phase change |

## Why it's built this way

The interesting part isn't the materials, it's making 100,000 of them run at
60fps in a browser.

**Cells are bytes, not objects.** The world is three flat typed arrays —
material, lifetime, colour jitter — instead of an array of cell objects. At
400×250 an object-per-cell design means 100,000 pointer chases and a fresh
garbage heap every frame.

**Still cells cost nothing.** The world is divided into 16×16 chunks. A chunk
only simulates if something inside it moved last frame, and moving a cell wakes
its chunk plus any neighbour whose border it touches. A settled pile of sand
falls out of the simulation entirely — which is why the *awake chunks* counter
drops to zero the moment everything comes to rest.

**One draw call, not 100,000.** Cells are written directly into an `ImageData`
buffer as 32-bit integers through a `Uint32Array` view, then blitted once per
frame and scaled up with smoothing off. Colour is a precomputed 256-shade
lookup per material, so the render loop is one array read per cell.

**Fixed-timestep physics.** An accumulator decouples simulation rate from
refresh rate, so sand falls at the same speed on a 60Hz laptop and a 144Hz
monitor. Catch-up is capped at 5 steps so a backgrounded tab doesn't try to
simulate ten seconds of physics in one frame when it returns.

**No directional bias.** The scan runs bottom-up, and the horizontal direction
alternates every frame. A fixed scan order makes every pile lean the same way.

### Measured

Taken in-page via `performance.now()`, 30-frame average, with 5,719 active
cells across 63 awake chunks:

| | per frame |
| --- | --- |
| `sim.step()` | **0.45 ms** |
| `renderer.draw()` | **0.34 ms** |
| total | **0.79 ms** of a 16.67 ms budget — ~21× headroom |

The live FPS / active-cell / awake-chunk counters in the top right are the same
numbers, running.

## Materials

| | Phase | Density | Notes |
| --- | --- | --- | --- |
| Sand | powder | 1600 | Piles; dissolves in acid |
| Water | liquid | 1000 | Quenches fire and lava |
| Oil | liquid | 780 | Floats on water; flammable |
| Acid | liquid | 1180 | Sinks through water; eats stone, sand, wood |
| Lava | liquid | 2400 | Ignites fuel; freezes to stone on contact with water |
| Fire | gas | 60 | Spreads to fuel, expires into smoke |
| Steam | gas | 90 | Rises, condenses back to water |
| Smoke | gas | 120 | Rises, fades |
| Wood | static | 2000 | Fuel |
| Stone | static | 2600 | Corrodible |

Behaviour comes from `phase` and `density`, never from a material name — adding
a material is one row in `src/materials.js`.

## Controls

- **Drag** to pour
- **1–9** select material, **Space** pause, **R** reset
- Touch supported; strokes are interpolated so fast drags don't leave gaps

## Running it

No build step and no dependencies — but ES modules need to be served over HTTP
rather than opened from the filesystem:

```sh
npx serve .
```

## Layout

```
index.html
style.css
src/
  main.js         loop, fixed timestep, wiring
  simulation.js   cellular automata, chunked dirty rects
  renderer.js     ImageData pixel writes, colour LUT
  materials.js    material table
  levels.js       terrain primitives, objectives
  input.js        pointer/touch, stroke interpolation
  ui.js           palette, HUD, overlays
```

---

Built by [Ali Hassan](https://ali-hassan-delta.vercel.app/) ·
[GitHub](https://github.com/alihassn10)
