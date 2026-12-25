// Zero-dependency PNG encoder & decoder for sprite collections and game generation.
import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

export function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function pngBufferToDataUrl(buf) {
  return `data:image/png;base64,${buf.toString('base64')}`;
}

export function dataUrlToPngBuffer(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('Expected a data:image/png;base64,... string.');
  }
  return Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
}

export function readPngSize(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature.');
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Decodes standard non-interlaced 8-bit PNG buffers (grayscale, RGB, indexed, GA, RGBA)
 * into a flat RGBA Buffer.
 */
export function decodePng(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature.');
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idatParts = [];

  let offset = 8;
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (interlace !== 0) {
    throw new Error('Interlaced PNGs are not supported by the built-in decoder.');
  }
  if (bitDepth !== 8 && !(colorType === 3 && (bitDepth === 1 || bitDepth === 2 || bitDepth === 4))) {
    throw new Error(`Unsupported PNG bit depth (${bitDepth}) for color type ${colorType}.`);
  }

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) {
    throw new Error(`Unsupported PNG color type: ${colorType}.`);
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatParts));
  const rowBits = width * channels * bitDepth;
  const scanLen = Math.ceil(rowBits / 8);
  const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
  const recon = Buffer.alloc(scanLen * height);

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (scanLen + 1)];
    const srcRow = y * (scanLen + 1) + 1;
    const dstRow = y * scanLen;
    for (let x = 0; x < scanLen; x++) {
      const rawByte = inflated[srcRow + x];
      const a = x >= bpp ? recon[dstRow + x - bpp] : 0;
      const b = y > 0 ? recon[dstRow - scanLen + x] : 0;
      const c = y > 0 && x >= bpp ? recon[dstRow - scanLen + x - bpp] : 0;
      let val = rawByte;
      if (filter === 1) val = (rawByte + a) & 0xff;
      else if (filter === 2) val = (rawByte + b) & 0xff;
      else if (filter === 3) val = (rawByte + Math.floor((a + b) / 2)) & 0xff;
      else if (filter === 4) val = (rawByte + paeth(a, b, c)) & 0xff;
      recon[dstRow + x] = val;
    }
  }

  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rowStart = y * scanLen;
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * 4;
      if (colorType === 6) {
        const s = rowStart + x * 4;
        rgba[out] = recon[s];
        rgba[out + 1] = recon[s + 1];
        rgba[out + 2] = recon[s + 2];
        rgba[out + 3] = recon[s + 3];
      } else if (colorType === 2) {
        const s = rowStart + x * 3;
        rgba[out] = recon[s];
        rgba[out + 1] = recon[s + 1];
        rgba[out + 2] = recon[s + 2];
        rgba[out + 3] = 255;
      } else if (colorType === 4) {
        const s = rowStart + x * 2;
        rgba[out] = recon[s];
        rgba[out + 1] = recon[s];
        rgba[out + 2] = recon[s];
        rgba[out + 3] = recon[s + 1];
      } else if (colorType === 0) {
        const v = recon[rowStart + x];
        rgba[out] = v;
        rgba[out + 1] = v;
        rgba[out + 2] = v;
        rgba[out + 3] = 255;
      } else if (colorType === 3) {
        if (!palette) throw new Error('Indexed PNG missing PLTE chunk.');
        let idx = 0;
        if (bitDepth === 8) {
          idx = recon[rowStart + x];
        } else {
          const perByte = 8 / bitDepth;
          const byte = recon[rowStart + Math.floor(x / perByte)];
          const shift = (perByte - 1 - (x % perByte)) * bitDepth;
          idx = (byte >> shift) & ((1 << bitDepth) - 1);
        }
        rgba[out] = palette[idx * 3] ?? 0;
        rgba[out + 1] = palette[idx * 3 + 1] ?? 0;
        rgba[out + 2] = palette[idx * 3 + 2] ?? 0;
        rgba[out + 3] = trns && idx < trns.length ? trns[idx] : 255;
      }
    }
  }

  return { width, height, rgba };
}

export function cropRgba(src, sx, sy, sw, sh) {
  const out = Buffer.alloc(sw * sh * 4, 0);
  for (let y = 0; y < sh; y++) {
    const srcY = sy + y;
    if (srcY < 0 || srcY >= src.height) continue;
    for (let x = 0; x < sw; x++) {
      const srcX = sx + x;
      if (srcX < 0 || srcX >= src.width) continue;
      const si = (srcY * src.width + srcX) * 4;
      const di = (y * sw + x) * 4;
      out[di] = src.rgba[si];
      out[di + 1] = src.rgba[si + 1];
      out[di + 2] = src.rgba[si + 2];
      out[di + 3] = src.rgba[si + 3];
    }
  }
  return out;
}
