// Helpers to pack/unpack modular game scripts into MapData.scriptsZip data URLs.
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

export const SCRIPTS_ZIP_PREFIX = 'data:application/zip;base64,';

export async function packScriptsMap(filesByName) {
  const zip = new JSZip();
  for (const name of Object.keys(filesByName).sort()) {
    zip.file(name, filesByName[name]);
  }
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return `${SCRIPTS_ZIP_PREFIX}${buf.toString('base64')}`;
}

export async function packScriptsDir(dirPath, { extensions = ['.js'] } = {}) {
  const filesByName = {};
  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((d) => d.isFile() && extensions.some((ext) => d.name.endsWith(ext)))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    filesByName[entry.name] = fs.readFileSync(path.join(dirPath, entry.name), 'utf8');
  }
  return {
    scriptsZip: await packScriptsMap(filesByName),
    scriptFiles: Object.keys(filesByName),
  };
}

export async function unpackScriptsZip(scriptsZip) {
  if (!scriptsZip || typeof scriptsZip !== 'string') return {};
  const b64 = scriptsZip.replace(/^data:[^,]+,/, '');
  const zip = await JSZip.loadAsync(Buffer.from(b64, 'base64'));
  const out = {};
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    out[name] = await entry.async('string');
  }
  return out;
}
