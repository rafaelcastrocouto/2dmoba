# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-26

### Added
- Multi-game engine (`Engine`) and 11-mode editor supporting `empty`, `moba`, `rts`, `td`, `chess`, `tetro`, and `life-sim`.
- Shared particle sprite atlas (`assets/particle-sprites.png/.json`) with Firefly Dust, Path/Object/UI/Action mode particle emitter support, and main menu ambient particles.
- Global **Particles** toggle in Options (on by default) controlling both UI overlays and world particle emitters/bursts.
- Semantic versioning (`package.json` single source of truth, `scripts/version.mjs` bump CLI, Vite `__APP_VERSION__` + `<meta name="app-version">` injection, and Start Menu version badge).

### Changed
- Optimized particle rendering with `0.5×` pixel-upscaled overlays, pre-allocated fixed-size `ParticlePool` with `O(1)` swap-and-pop removal, auto-hidden idle overlay canvases, compiled world emitter caching, viewport culling, two-pass draw batching, and live `maxFps`/`vsync` pacing.
- Renamed Vite source HTML entry to `src/vite_template.html` and moved build output from `dist/` to `build/build.html`, keeping root `index.html` as the only `index.html`.

### Fixed
- Decoupled FPS-cap frame pacing from elapsed simulation `dt` in the main game loop, raised the pause clamp to `0.25s` with `<= 1/60s` sub-stepping, switched camera smoothing to exponential decay, and moved `moveClickPulse` timing from the renderer into `updateTransientEffects`.
