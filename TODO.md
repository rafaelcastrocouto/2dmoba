# Project TODO & VFX Roadmap

This file tracks planned pixel-art particle VFX sprites for `assets/particle-sprites.png` / `assets/particle-sprites.json`, particle system follow-ups, and incomplete roadmap/codebase tasks from [`src/ARCHITECTURE.md`](src/ARCHITECTURE.md).

---

## 1. Planned Particle VFX Sprites (`assets/particle-sprites.png` & `.json`)

> **Art Pipeline Reminder (`AGENTS.md`):** Use AI image generation or reuse existing crisp 16-bit SNES-style sprites with dark/high-contrast silhouettes on transparent RGBA backgrounds. Avoid creating sprite artwork with procedural canvas draw functions. Pack new sprites into `assets/particle-sprites.png` and register their rects in `assets/particle-sprites.json`, then run `npm run sprites:update` (or `npm run build`).

### Currently Shipped
- [x] `particle_firefly_dust` (`16×16` centered in `32×32` cell) — Warm golden ambient floating mote used on the Start Menu and default editor emitters.

### Priority VFX Sprite Batch (for Current Games)
| Sprite Key(s) | Category | Suggested Size | Frames | Target Games | Notes |
| --- | --- | --- | --- | --- | --- |
| `particle_explosion_0..3` | Explosion | `24×24` or `32×32` | 4 | RTS, TD, MOBA | Core flash → fireball → billowing ember cloud → dissipating ring |
| `particle_electricity_0..2` | Electricity | `16×16` or `24×24` | 3 | MOBA, TD, RTS | Jagged cyan/white lightning arc spark for chain/stun/tesla hits |
| `particle_magic_orb_0..2` | Magic | `16×16` | 3 | MOBA, TD, Life-Sim | Glowing arcane/violet rune orb or twinkling spell mote |
| `particle_impact_0..2` | Impact | `16×16` | 3 | MOBA, RTS, TD, Chess | Crisp radial hit-flash star / white-gold spark burst |
| `particle_fire_0..3` | Fire | `16×16` | 4 | MOBA, RTS, TD, Life-Sim | Looping orange/yellow flame tongue & rising ember |
| `particle_poison_0..2` | Poison | `16×16` | 3 | MOBA, TD | Acid green bubble pop / toxic vapor puff |
| `particle_smoke_0..3` | Smoke | `16×16` | 4 | RTS, TD, MOBA | Soft grey/blue-tinted puff for cannons, ruins, and dust trails |
| `particle_frost_0..1` | Frost | `16×16` | 2 | MOBA, TD | Faceted ice crystal shard & chilling mist flake |
| `particle_heal_0..1` | Heal | `16×16` | 2 | MOBA, Life-Sim | Emerald cross / warm heart sparkle rising on recovery or care |
| `particle_slash_0..2` | Melee | `24×24` | 3 | MOBA, RTS | Curved crescent sword/claw slash arc & shockwave ring |
| `particle_coin_glint_0..1` | Reward | `16×16` | 2 | MOBA, RTS, TD, Tetro, Life-Sim | Four-point gold star glint for coins, clears, captures, and rewards |
| `particle_debris_chip_0..1` | Debris | `16×16` | 2 | RTS, TD, Tetro | Small stone/wood chip flying on structure damage or block lock |

### Multi-Frame Animation Wiring
- [ ] Add optional `spriteKeys?: string[]` or frame-sequence animation playback (`frameAnimations`) directly on `ParticleEmitterConfig` so multi-frame VFX (`explosion_0..3`, `fire_0..3`, etc.) animate smoothly over each particle's lifetime.
- [ ] Add particle sprite sheet expansion & layout automation note in `scripts/game-generation/README.md` once the multi-frame sheet grows beyond 1×1.

---

## 2. Particle System & Editor Follow-Ups

- [ ] **Real-time Editor Canvas Preview:** Render active Path, Path Point, and Object particle emitters directly inside the Game Editor viewport (`EditorViewport`) when selected or toggled on, without entering Play/Test mode.
- [ ] **Offscreen Tint Cache:** Support crisp pixel-art per-sprite color tinting in `worldPass.ts` and `ParticleCanvasOverlay.tsx` via an offscreen canvas cache (`source-atop` multiply mask) so `emitter.tint` tints sprite pixels rather than only fallback squares.
- [ ] **Custom Emitter Presets:** Allow saving, renaming, and deleting user-authored emitter presets inside the editor (stored in `localStorage` or game JSON).
- [ ] **UI Action Mode Element Picker:** Upgrade the UI element ID datalist input in Action Mode to a grouped dropdown synced with `getEffectiveScreenDomElements` so default/dynamic HUD buttons appear without manually editing `ui.json`.
- [ ] **Migrate Built-in Game VFX to Native Emitters:**
  - [ ] Sunny Life (`games/life-sim/life-sim.json`): Replace custom JS sparkle/dust bursts with native editor emitters + Action Mode `set_particle_emission` rules.
  - [ ] MOBA (`games/moba/moba.json`): Add ambient fountain/forge particles and wire hit/spell burst presets to the new VFX sprite batch.
  - [ ] RTS (`games/rts/rts.json`): Add smoke/fire emitters on damaged structures and explosion bursts on destruction.
  - [ ] TD (`games/td/td.json`): Wire element-matched emitters (fire, frost, poison, electricity, gold glint) to tower attacks and enemy deaths.
  - [ ] Chess (`games/chess/chess.json`): Add subtle ambient dust or capture glint bursts using the new UI/world emitters.
  - [ ] Tetro (`games/tetro/tetro.json`): Add line-clear sparkle/debris bursts via native emitter configs.
- [ ] **UI Screen Overlay Coverage:** Extend `ParticleCanvasOverlay` mount support to remaining built-in shell/game screens (`GameSelectMenu`, `PauseModal`, `OptionsModal`, `GameOverModal`, etc.) whenever a screen node in `src/ui.json` or game `uiFlow` enables `particleEmitter`.

---

## 3. Incomplete Codebase & Multi-Genre Roadmap TODOs

### Existing Built-In Games — Planned Expansions
- [ ] **MOBA (`games/moba/moba.json`)** — Expand from the current playable hero roster to the full 10-hero roster outlined in `src/ARCHITECTURE.md` (per-hero sprite sheets, custom `onCastAbility`/`onAutoAttack`/`onUnitDeath` scripts, multi-lane/3v3 balancing).
- [ ] **RTS (`games/rts/rts.json`)** — Evaluate dynamic footprint pathfinding, improved unit formations, and destructible building VFX.
- [ ] **TD (`games/td/td.json`)** — Evaluate hero units, active player spells, and elemental status VFX.
- [ ] **Chess (`games/chess/chess.json`)** — Add optional ambient lighting/dust polish and capture VFX.
- [ ] **Empty Starter (`games/empty/empty.json`)** — Verify starter stays clean and minimal as new editor features (like particles) land.

### Planned Genres (`src/ARCHITECTURE.md` — 25 Remaining)

#### Low Complexity
- [ ] Space Ship (Asteroids-style)
- [ ] Snake 2D (`.io` style with AI)
- [ ] Logic: Sudoku
- [ ] Arcade Block (Breakout-style)
- [ ] Puzzle Grid (Minesweeper-style)
- [ ] Idle Clicker

#### Low–Medium / Medium Complexity
- [ ] Dating Sim / Visual Novel
- [ ] War Planes (Vertical Shmup)
- [ ] Mini Race (Top-Down Off-Road)
- [ ] Side Scroller (Action Platformer)
- [ ] Puzzle Platformer (Lemmings-style)
- [ ] Billiards / Mini Golf
- [ ] Click Puzzle / Hidden Object
- [ ] Action Arcade (Maze Chase)
- [ ] Bullet Hell (Survivor-style)

#### Medium–High / High Complexity
- [ ] Farming Sim
- [ ] Card Battler
- [ ] Rhythm Game
- [ ] Tactical Shooter (Isometric Helicopter)
- [ ] Dungeon Crawler (Action RPG)
- [ ] Turn-Based RPG
- [ ] Fighting Game (2D)
- [ ] Tycoon / City Builder
- [ ] Survival Crafting
- [ ] Pinball
- [ ] Artillery Strategy (Turn-Based Destructible Terrain)
