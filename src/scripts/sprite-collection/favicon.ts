import fs from 'node:fs';
import path from 'node:path';
import { encodePng, resizeRgbaNearest } from './pngCodec';

export function encodeIco(
  images: Array<{ width: number; height: number; rgba: Uint8Array }>
): Buffer {
  const pngBuffers = images.map((img) => ({
    width: img.width,
    height: img.height,
    png: encodePng(img.width, img.height, img.rgba),
  }));
  const headerSize = 6;
  const dirEntrySize = 16;
  const totalDirSize = headerSize + dirEntrySize * pngBuffers.length;
  const header = Buffer.alloc(totalDirSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngBuffers.length, 4);

  let dataOffset = totalDirSize;
  pngBuffers.forEach((entry, idx) => {
    const base = headerSize + idx * dirEntrySize;
    header[base] = entry.width >= 256 ? 0 : entry.width;
    header[base + 1] = entry.height >= 256 ? 0 : entry.height;
    header[base + 2] = 0;
    header[base + 3] = 0;
    header.writeUInt16LE(1, base + 4);
    header.writeUInt16LE(32, base + 6);
    header.writeUInt32LE(entry.png.length, base + 8);
    header.writeUInt32LE(dataOffset, base + 12);
    dataOffset += entry.png.length;
  });

  return Buffer.concat([header, ...pngBuffers.map((entry) => entry.png)]);
}

export function writeFaviconIcoFromRgba(
  width: number,
  height: number,
  rgba: Uint8Array,
  faviconPath: string
): void {
  const sizes = [16, 32];
  const entries = sizes.map((size) => ({
    width: size,
    height: size,
    rgba: resizeRgbaNearest(rgba, width, height, size, size),
  }));
  fs.mkdirSync(path.dirname(faviconPath), { recursive: true });
  fs.writeFileSync(faviconPath, encodeIco(entries));
}
