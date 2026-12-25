// Generic game-generation toolkit & CLI for sprites:update.
// Re-exports shared helpers for scaffolding new games under games/<id>/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSpritesUpdate } from './sprites-update.mjs';

export * from './atlas.mjs';
export * from './game-builder.mjs';
export * from './pixel-canvas.mjs';
export * from './png.mjs';
export * from './scripts-zip.mjs';
export { runSpritesUpdate } from './sprites-update.mjs';

function printHelp() {
  console.log(`Usage: node scripts/game-generation/index.mjs <command> [gameIds...] [options]

Commands:
  update [gameIds...]          Sync artist sprite sheets into games/<id>/<id>.json and rebuild index.html

Options:
  --from-json                  Export Editor-edited atlasImageDataUrl & atlasLayout from game JSON to PNG/JSON
  --export-sprites             Also write individual sprite PNGs (including Editor customSprites) to games/<id>/sprites/
  --no-build                   Skip running "npm run build" after updating game JSON files
  --help, -h                   Show this help message
`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    process.exit(0);
  }
  if (cmd !== 'update') {
    console.error(`Unknown command "${cmd}".`);
    printHelp();
    process.exit(1);
  }
  const flags = new Set(args.slice(1).filter((a) => a.startsWith('--')));
  const filterIds = args.slice(1).filter((a) => !a.startsWith('--'));
  try {
    runSpritesUpdate({
      rootDir: process.cwd(),
      filterIds,
      fromJson: flags.has('--from-json'),
      exportSprites: flags.has('--export-sprites'),
      buildIndex: !flags.has('--no-build'),
    });
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
