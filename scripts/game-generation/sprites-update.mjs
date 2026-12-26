// Syncs artist sprite collections into games/<id>/<id>.json + root index.html,
// and optionally exports Editor-edited atlas PNG/JSON and individual sprite PNGs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeManifestEntries,
  readSpriteManifest,
  writeSpriteManifest,
} from './atlas.mjs';
import {
  cropRgba,
  dataUrlToPngBuffer,
  decodePng,
  encodePng,
  pngBufferToDataUrl,
  readPngSize,
} from './png.mjs';

function findGameEntries(rootDir, filterIds) {
  const gamesDir = path.join(rootDir, 'games');
  if (!fs.existsSync(gamesDir)) return [];
  const entries = [];
  for (const dirName of fs.readdirSync(gamesDir).sort()) {
    if (filterIds.length > 0 && !filterIds.includes(dirName)) continue;
    const gameDir = path.join(gamesDir, dirName);
    if (!fs.statSync(gameDir).isDirectory()) continue;
    const files = fs.readdirSync(gameDir);
    const jsonName = files.find((f) => f === `${dirName}.json`);
    const colPngName = files.find((f) => f.endsWith('-sprite-collection.png'));
    const colJsonName = files.find((f) => f.endsWith('-sprite-collection.json'));
    if (!jsonName) continue;
    entries.push({
      id: dirName,
      gameDir,
      jsonPath: path.join(gameDir, jsonName),
      colPngPath: colPngName ? path.join(gameDir, colPngName) : path.join(gameDir, `${dirName}-sprite-collection.png`),
      colJsonPath: colJsonName ? path.join(gameDir, colJsonName) : path.join(gameDir, `${dirName}-sprite-collection.json`),
    });
  }
  return entries;
}

function validateManifestBounds(entries, width, height, label) {
  const warnings = [];
  for (const s of entries) {
    if (!s || typeof s.key !== 'string') continue;
    if (s.x < 0 || s.y < 0 || s.x + s.w > width || s.y + s.h > height) {
      warnings.push(`${label}: sprite "${s.key}" (${s.x},${s.y} ${s.w}x${s.h}) exceeds sheet ${width}x${height}`);
    }
  }
  return warnings;
}

function exportIndividualSprites(entry, gameData, sheetPngBuf) {
  const manifest = gameData.atlasLayout ?? (fs.existsSync(entry.colJsonPath) ? readSpriteManifest(entry.colJsonPath) : null);
  const sprites = normalizeManifestEntries(manifest);
  const customSprites = gameData.customSprites && typeof gameData.customSprites === 'object' ? gameData.customSprites : {};
  const outDir = path.join(entry.gameDir, 'sprites');
  fs.mkdirSync(outDir, { recursive: true });

  const decodedSheet = sheetPngBuf ? decodePng(sheetPngBuf) : null;
  const writtenKeys = new Set();
  let count = 0;

  // 1. Export Editor-edited individual customSprites first (highest priority)
  for (const [key, dataUrl] of Object.entries(customSprites)) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) continue;
    const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '_');
    fs.writeFileSync(path.join(outDir, `${safeKey}.png`), dataUrlToPngBuffer(dataUrl));
    writtenKeys.add(key);
    count++;
  }

  // 2. Crop remaining sprites from the atlas PNG
  if (decodedSheet) {
    for (const s of sprites) {
      if (!s || typeof s.key !== 'string' || writtenKeys.has(s.key)) continue;
      if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || !Number.isFinite(s.w) || !Number.isFinite(s.h)) continue;
      if (s.w <= 0 || s.h <= 0) continue;
      const rgba = cropRgba(decodedSheet, Math.floor(s.x), Math.floor(s.y), Math.floor(s.w), Math.floor(s.h));
      const safeKey = s.key.replace(/[^a-zA-Z0-9_-]/g, '_');
      fs.writeFileSync(path.join(outDir, `${safeKey}.png`), encodePng(Math.floor(s.w), Math.floor(s.h), rgba));
      count++;
    }
  }

  return count;
}

export function runSpritesUpdate({
  rootDir = process.cwd(),
  filterIds = [],
  fromJson = false,
  exportSprites = false,
  buildIndex = true,
} = {}) {
  const entries = findGameEntries(rootDir, filterIds);
  if (entries.length === 0) {
    console.log(filterIds.length > 0 ? `No games matched: ${filterIds.join(', ')}` : 'No games found under games/.');
    return { updatedGames: 0, exportedFiles: 0, warnings: [] };
  }

  let updatedGames = 0;
  let exportedFiles = 0;
  const warnings = [];

  for (const entry of entries) {
    const gameData = JSON.parse(fs.readFileSync(entry.jsonPath, 'utf8'));

    if (fromJson) {
      // Export Editor-edited atlas image + manifest from games/<id>/<id>.json -> *-sprite-collection.png/.json
      let sheetBuf = null;
      if (typeof gameData.atlasImageDataUrl === 'string' && gameData.atlasImageDataUrl.startsWith('data:image/png;base64,')) {
        sheetBuf = dataUrlToPngBuffer(gameData.atlasImageDataUrl);
        fs.writeFileSync(entry.colPngPath, sheetBuf);
        exportedFiles++;
      } else {
        warnings.push(`${entry.id}: missing embedded atlasImageDataUrl; skipped PNG export.`);
      }

      if (gameData.atlasLayout && typeof gameData.atlasLayout === 'object') {
        const nextManifest = { ...gameData.atlasLayout };
        if (sheetBuf) {
          const size = readPngSize(sheetBuf);
          nextManifest.sheetWidth = size.width;
          nextManifest.sheetHeight = size.height;
          warnings.push(
            ...validateManifestBounds(normalizeManifestEntries(nextManifest), size.width, size.height, entry.id)
          );
        }
        writeSpriteManifest(entry.colJsonPath, nextManifest);
        exportedFiles++;
      }

      let cropped = 0;
      if (exportSprites) {
        cropped = exportIndividualSprites(
          entry,
          gameData,
          sheetBuf ?? (fs.existsSync(entry.colPngPath) ? fs.readFileSync(entry.colPngPath) : null)
        );
        exportedFiles += cropped;
      }

      console.log(
        `[export] ${entry.id}: wrote ${path.relative(rootDir, entry.colPngPath)} & manifest` +
          (exportSprites ? ` (+${cropped} individual sprites)` : '')
      );
      continue;
    }

    // Default: sync artist-edited *-sprite-collection.png/.json -> games/<id>/<id>.json
    let changed = false;
    let sheetBuf = null;

    if (fs.existsSync(entry.colPngPath)) {
      sheetBuf = fs.readFileSync(entry.colPngPath);
      const { width, height } = readPngSize(sheetBuf);
      const nextUrl = pngBufferToDataUrl(sheetBuf);
      if (gameData.atlasImageDataUrl !== nextUrl) {
        gameData.atlasImageDataUrl = nextUrl;
        changed = true;
      }

      if (fs.existsSync(entry.colJsonPath)) {
        const manifest = readSpriteManifest(entry.colJsonPath);
        if (manifest.sheetWidth !== width || manifest.sheetHeight !== height) {
          manifest.sheetWidth = width;
          manifest.sheetHeight = height;
          writeSpriteManifest(entry.colJsonPath, manifest);
        }
        warnings.push(
          ...validateManifestBounds(normalizeManifestEntries(manifest), width, height, entry.id)
        );
        const nextLayoutJson = JSON.stringify(manifest);
        if (JSON.stringify(gameData.atlasLayout ?? null) !== nextLayoutJson) {
          gameData.atlasLayout = manifest;
          changed = true;
        }
      } else {
        warnings.push(`${entry.id}: missing ${path.basename(entry.colJsonPath)}.`);
      }
    } else {
      warnings.push(`${entry.id}: missing ${path.basename(entry.colPngPath)}.`);
    }

    if (changed) {
      fs.writeFileSync(entry.jsonPath, JSON.stringify(gameData));
      updatedGames++;
      console.log(`[update] ${entry.id}: synced ${path.basename(entry.colPngPath)} -> ${path.basename(entry.jsonPath)}`);
    } else {
      console.log(`[ok] ${entry.id}: already in sync`);
    }

    if (exportSprites) {
      const cropped = exportIndividualSprites(entry, gameData, sheetBuf);
      exportedFiles += cropped;
      console.log(`[sprites] ${entry.id}: exported ${cropped} PNGs to games/${entry.id}/sprites/`);
    }
  }

  // Validate shared platform sprite collection under assets/
  const assetsPng = path.join(rootDir, 'assets', 'sprite-collection.png');
  const assetsJson = path.join(rootDir, 'assets', 'sprite-collection.json');
  if (filterIds.length === 0 && fs.existsSync(assetsPng) && fs.existsSync(assetsJson)) {
    const size = readPngSize(fs.readFileSync(assetsPng));
    const manifest = readSpriteManifest(assetsJson);
    if (manifest.sheetWidth !== size.width || manifest.sheetHeight !== size.height) {
      manifest.sheetWidth = size.width;
      manifest.sheetHeight = size.height;
      writeSpriteManifest(assetsJson, manifest);
      console.log(`[update] assets: synced sprite-collection.json (${size.width}x${size.height})`);
    }
    warnings.push(
      ...validateManifestBounds(normalizeManifestEntries(manifest), size.width, size.height, 'assets')
    );
  }
  const particlePng = path.join(rootDir, 'assets', 'particle-sprites.png');
  const particleJson = path.join(rootDir, 'assets', 'particle-sprites.json');
  if (filterIds.length === 0 && fs.existsSync(particlePng) && fs.existsSync(particleJson)) {
    const size = readPngSize(fs.readFileSync(particlePng));
    const manifest = readSpriteManifest(particleJson);
    if (manifest.sheetWidth !== size.width || manifest.sheetHeight !== size.height) {
      manifest.sheetWidth = size.width;
      manifest.sheetHeight = size.height;
      writeSpriteManifest(particleJson, manifest);
      console.log(`[update] assets: synced particle-sprites.json (${size.width}x${size.height})`);
    }
    warnings.push(
      ...validateManifestBounds(normalizeManifestEntries(manifest), size.width, size.height, 'particles')
    );
  }

  for (const w of warnings) {
    console.warn(`[warn] ${w}`);
  }

  if (buildIndex && !fromJson) {
    console.log('[build] Regenerating root index.html...');
    const res = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    if (res.status !== 0) {
      throw new Error(`Build failed with exit code ${res.status ?? 1}.`);
    }
  }

  return { updatedGames, exportedFiles, warnings };
}
