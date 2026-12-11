import zlib from 'node:zlib';

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.alloc(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  Buffer.from(data).copy(out, 8);
  const crcInput = out.subarray(4, 8 + len);
  out.writeUInt32BE(crc32(crcInput), 8 + len);
  return out;
}

export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0;
    const rowIn = y * stride;
    Buffer.from(rgba.buffer, rgba.byteOffset + rowIn, stride).copy(raw, rowOut + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function resizeRgbaNearest(
  rgba: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8Array {
  if (srcW === dstW && srcH === dstH) {
    return new Uint8Array(rgba);
  }
  const out = new Uint8Array(dstW * dstH * 4);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / dstW));
      const sIdx = (sy * srcW + sx) * 4;
      const dIdx = (y * dstW + x) * 4;
      out[dIdx] = rgba[sIdx];
      out[dIdx + 1] = rgba[sIdx + 1];
      out[dIdx + 2] = rgba[sIdx + 2];
      out[dIdx + 3] = rgba[sIdx + 3];
    }
  }
  return out;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanlines(
  raw: Uint8Array,
  width: number,
  height: number,
  bppBits: number
): Uint8Array {
  const rowBytes = Math.ceil((width * bppBits) / 8);
  const filterStep = Math.max(1, Math.ceil(bppBits / 8));
  const out = new Uint8Array(rowBytes * height);

  for (let y = 0; y < height; y++) {
    const inOff = y * (rowBytes + 1);
    const filter = raw[inOff];
    const outOff = y * rowBytes;

    for (let x = 0; x < rowBytes; x++) {
      const val = raw[inOff + 1 + x];
      const a = x >= filterStep ? out[outOff + x - filterStep] : 0;
      const b = y > 0 ? out[(y - 1) * rowBytes + x] : 0;
      const c = y > 0 && x >= filterStep ? out[(y - 1) * rowBytes + x - filterStep] : 0;

      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;

      out[outOff + x] = recon;
    }
  }
  return out;
}

export function decodePng(buffer: Buffer): { width: number; height: number; rgba: Uint8Array } {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buffer[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idatChunks: Buffer[] = [];

  while (offset + 8 <= buffer.length) {
    const len = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    const chunk = buffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    } else if (type === 'PLTE') {
      palette = new Uint8Array(chunk);
    } else if (type === 'tRNS') {
      trns = new Uint8Array(chunk);
    } else if (type === 'IDAT') {
      idatChunks.push(chunk);
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }

  if (width <= 0 || height <= 0) throw new Error('Invalid PNG dimensions');
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));

  const channels =
    colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 4;
  const bppBits = channels * bitDepth;
  const rgba = new Uint8Array(width * height * 4);

  const decodePixelsInto = (
    unfiltered: Uint8Array,
    pw: number,
    ph: number,
    mapCoord: (lx: number, ly: number) => [number, number]
  ) => {
    const rowBytes = Math.ceil((pw * bppBits) / 8);
    for (let ly = 0; ly < ph; ly++) {
      const rowOff = ly * rowBytes;
      for (let lx = 0; lx < pw; lx++) {
        const [gx, gy] = mapCoord(lx, ly);
        const dst = (gy * width + gx) * 4;
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 255;

        if (colorType === 6) {
          const byteStep = bitDepth === 16 ? 8 : 4;
          const idx = rowOff + lx * byteStep;
          const step = bitDepth === 16 ? 2 : 1;
          r = unfiltered[idx];
          g = unfiltered[idx + step];
          b = unfiltered[idx + step * 2];
          a = unfiltered[idx + step * 3];
        } else if (colorType === 2) {
          const byteStep = bitDepth === 16 ? 6 : 3;
          const idx = rowOff + lx * byteStep;
          const step = bitDepth === 16 ? 2 : 1;
          r = unfiltered[idx];
          g = unfiltered[idx + step];
          b = unfiltered[idx + step * 2];
          if (trns && trns.length >= 6) {
            if (r === trns[1] && g === trns[3] && b === trns[5]) a = 0;
          }
        } else if (colorType === 3) {
          let index = 0;
          if (bitDepth === 8) {
            index = unfiltered[rowOff + lx];
          } else {
            const perByte = 8 / bitDepth;
            const bIdx = rowOff + Math.floor(lx / perByte);
            const shift = (perByte - 1 - (lx % perByte)) * bitDepth;
            index = (unfiltered[bIdx] >> shift) & ((1 << bitDepth) - 1);
          }
          if (palette && index * 3 + 2 < palette.length) {
            r = palette[index * 3];
            g = palette[index * 3 + 1];
            b = palette[index * 3 + 2];
            a = trns && index < trns.length ? trns[index] : 255;
          }
        } else if (colorType === 0) {
          let v = 0;
          if (bitDepth === 8) v = unfiltered[rowOff + lx];
          else if (bitDepth === 16) v = unfiltered[rowOff + lx * 2];
          else {
            const perByte = 8 / bitDepth;
            const bIdx = rowOff + Math.floor(lx / perByte);
            const shift = (perByte - 1 - (lx % perByte)) * bitDepth;
            const maxVal = (1 << bitDepth) - 1;
            v = Math.round(((unfiltered[bIdx] >> shift) & maxVal) * (255 / maxVal));
          }
          r = g = b = v;
          if (trns && trns.length >= 2 && v === trns[1]) a = 0;
        } else if (colorType === 4) {
          const step = bitDepth === 16 ? 2 : 1;
          const idx = rowOff + lx * step * 2;
          r = g = b = unfiltered[idx];
          a = unfiltered[idx + step];
        }

        rgba[dst] = r;
        rgba[dst + 1] = g;
        rgba[dst + 2] = b;
        rgba[dst + 3] = a;
      }
    }
  };

  if (interlace === 0) {
    const unfiltered = unfilterScanlines(inflated, width, height, bppBits);
    decodePixelsInto(unfiltered, width, height, (x, y) => [x, y]);
  } else {
    const passes = [
      [0, 0, 8, 8],
      [4, 0, 8, 8],
      [0, 4, 4, 8],
      [2, 0, 4, 4],
      [0, 2, 2, 4],
      [1, 0, 2, 2],
      [0, 1, 1, 2],
    ];
    let inPos = 0;
    for (const [x0, y0, dx, dy] of passes) {
      const pw = Math.ceil((width - x0) / dx);
      const ph = Math.ceil((height - y0) / dy);
      if (pw <= 0 || ph <= 0) continue;
      const rowBytes = Math.ceil((pw * bppBits) / 8);
      const passBytes = (rowBytes + 1) * ph;
      const passSlice = inflated.subarray(inPos, inPos + passBytes);
      inPos += passBytes;
      const unfiltered = unfilterScanlines(passSlice, pw, ph, bppBits);
      decodePixelsInto(unfiltered, pw, ph, (lx, ly) => [x0 + lx * dx, y0 + ly * dy]);
    }
  }

  return { width, height, rgba };
}
