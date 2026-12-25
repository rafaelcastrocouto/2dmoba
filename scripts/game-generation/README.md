# Game Generation & Sprite Sync Helpers

Reusable tooling for scaffolding new games under `games/<id>/` and keeping artist sprite collections synchronized with game JSONs and the root `index.html` bundle.

## Asset Creation Priority

1. **Reuse existing sprites** from `assets/` or the game's sprite collection.
2. **Use AI image generators** (or artist-delivered PNGs) for new artwork.
3. **Do not use canvas to generate images** while creating new games only for procedural mechanics.

## `npm run sprites:update`

```bash
# Sync artist-edited sprite collections into games/<id>/<id>.json and rebuild index.html
npm run sprites:update

# Limit to specific game folder(s) without rebuilding yet
npm run sprites:update -- moba life-sim --no-build

# Export Editor-edited atlas PNG + manifest from game JSON back to disk
npm run sprites:update -- empty --from-json

# Also export individual sprite PNGs (including Editor customSprites) for artists
npm run sprites:update -- life-sim --export-sprites --no-build
```

## Layout

- `index.mjs` — Barrel exports and `sprites:update` CLI entry point.
- `sprites-update.mjs` — Two-way sync between `games/<id>/*-sprite-collection.png/.json` and `games/<id>/<id>.json`, plus individual sprite PNG export and `index.html` rebuild.
- `png.mjs` — Zero-dependency PNG encoder, decoder, size reader, and RGBA cropper.
- `atlas.mjs` — Fixed-grid atlas layout/packing math matching `src/game/atlas.ts`.
- `scripts-zip.mjs` — JSZip pack/unpack helpers for modular `MapData.scriptsZip` game scripts.
- `game-builder.mjs` — Generic `createGameSkeleton`, `buildMinimalUiFlow`, `formatUiScreensJs`, and `writeGameJson`.
- `pixel-canvas.mjs` — Last-resort procedural rasterizer helper.
- `games/life-sim/` — Sunny Life script modules packed by `scripts/generate-life-sim.mjs`.
