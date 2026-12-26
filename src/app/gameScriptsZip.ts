import JSZip from 'jszip';

const ZIP_DATA_URL_PREFIX = 'data:application/zip;base64,';
const ALT_ZIP_DATA_URL_PREFIX = 'data:application/x-zip-compressed;base64,';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

const unzipCache = new Map<string, Record<string, string>>();
const MAX_CACHE_ENTRIES = 64;

export function cloneGameScripts(
  scripts?: Record<string, string>
): Record<string, string> | undefined {
  if (!scripts) return undefined;
  const out: Record<string, string> = {};
  for (const [name, code] of Object.entries(scripts)) {
    const key = name.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (key.length > 0 && typeof code === 'string') {
      out[key] = code;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cacheUnzipped(dataUrl: string, scripts: Record<string, string>): void {
  if (unzipCache.size >= MAX_CACHE_ENTRIES) {
    unzipCache.clear();
  }
  unzipCache.set(dataUrl, cloneGameScripts(scripts) ?? {});
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    const CHUNK = 0x8000;
    let bin = '';
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
      bin += String.fromCharCode(...slice);
    }
    return btoa(bin);
  }
  return Buffer.from(bytes).toString('base64');
}

function extractBase64Payload(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith(ZIP_DATA_URL_PREFIX)) {
    return trimmed.slice(ZIP_DATA_URL_PREFIX.length);
  }
  if (trimmed.startsWith(ALT_ZIP_DATA_URL_PREFIX)) {
    return trimmed.slice(ALT_ZIP_DATA_URL_PREFIX.length);
  }
  const genericDataMatch = /^data:[^;]*;base64,(.+)$/i.exec(trimmed);
  if (genericDataMatch) {
    return genericDataMatch[1];
  }
  return null;
}

export function isValidGameScriptsZipDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  const payload = extractBase64Payload(val);
  if (!payload || payload.length < 24) return false;
  try {
    const bytes = base64ToBytes(payload);
    if (bytes.length < 22) return false;
    // Standard ZIP local file header PK\x03\x04 or empty EOCD PK\x05\x06
    return (
      (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x05 && bytes[3] === 0x06)
    );
  } catch {
    return false;
  }
}

// --- CRC32 (IEEE 802.3) ---
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// --- Pure-TS RFC 1951 Synchronous Raw DEFLATE Inflater (BTYPE 0, 1, 2) ---
const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
  163, 195, 227, 258,
];
const LENGTH_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049,
  3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const CODE_LEN_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

interface HuffmanTable {
  maxBits: number;
  // Packed lookup or canonical decode arrays
  counts: Int32Array;
  symbols: Int32Array;
}

function buildHuffmanTable(lengths: Uint8Array, offset: number, count: number): HuffmanTable {
  let maxBits = 0;
  for (let i = 0; i < count; i++) {
    if (lengths[offset + i] > maxBits) maxBits = lengths[offset + i];
  }
  if (maxBits === 0) maxBits = 1;

  const counts = new Int32Array(maxBits + 1);
  for (let i = 0; i < count; i++) {
    const len = lengths[offset + i];
    if (len > 0) counts[len]++;
  }

  const offsets = new Int32Array(maxBits + 1);
  let total = 0;
  for (let bits = 1; bits <= maxBits; bits++) {
    offsets[bits] = total;
    total += counts[bits];
  }

  const symbols = new Int32Array(total);
  for (let sym = 0; sym < count; sym++) {
    const len = lengths[offset + sym];
    if (len > 0) {
      symbols[offsets[len]++] = sym;
    }
  }

  return { maxBits, counts, symbols };
}

const FIXED_LIT_TABLE = (() => {
  const lens = new Uint8Array(288);
  for (let i = 0; i <= 143; i++) lens[i] = 8;
  for (let i = 144; i <= 255; i++) lens[i] = 9;
  for (let i = 256; i <= 279; i++) lens[i] = 7;
  for (let i = 280; i <= 287; i++) lens[i] = 8;
  return buildHuffmanTable(lens, 0, 288);
})();

const FIXED_DIST_TABLE = (() => {
  const lens = new Uint8Array(32);
  lens.fill(5);
  return buildHuffmanTable(lens, 0, 32);
})();

function inflateRawSync(src: Uint8Array, expectedSize = 0): Uint8Array {
  let bytePos = 0;
  let bitBuf = 0;
  let bitCount = 0;

  const ensureBits = (n: number) => {
    while (bitCount < n) {
      if (bytePos >= src.length) {
        throw new Error('Unexpected end of compressed DEFLATE stream');
      }
      bitBuf |= src[bytePos++] << bitCount;
      bitCount += 8;
    }
  };

  const readBits = (n: number): number => {
    if (n === 0) return 0;
    ensureBits(n);
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  };

  const decodeSymbol = (table: HuffmanTable): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= table.maxBits; len++) {
      ensureBits(1);
      code |= bitBuf & 1;
      bitBuf >>>= 1;
      bitCount--;
      const count = table.counts[len];
      if (code - count < first) {
        return table.symbols[index + (code - first)];
      }
      index += count;
      first += count;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('Invalid Huffman symbol in DEFLATE stream');
  };

  let out = new Uint8Array(Math.max(256, expectedSize || src.length * 3));
  let outPos = 0;

  const ensureCap = (extra: number) => {
    if (outPos + extra <= out.length) return;
    let nextLen = out.length * 2;
    while (nextLen < outPos + extra) nextLen *= 2;
    const next = new Uint8Array(nextLen);
    next.set(out.subarray(0, outPos));
    out = next;
  };

  let bfinal = 0;
  do {
    bfinal = readBits(1);
    const btype = readBits(2);

    if (btype === 0) {
      // Stored uncompressed block
      bitBuf = 0;
      bitCount = 0;
      if (bytePos + 4 > src.length) throw new Error('Truncated stored block');
      const len = src[bytePos] | (src[bytePos + 1] << 8);
      const nlen = src[bytePos + 2] | (src[bytePos + 3] << 8);
      bytePos += 4;
      if ((len ^ 0xffff) !== nlen) throw new Error('Corrupt stored block length');
      if (bytePos + len > src.length) throw new Error('Truncated stored block data');
      ensureCap(len);
      out.set(src.subarray(bytePos, bytePos + len), outPos);
      outPos += len;
      bytePos += len;
    } else if (btype === 1 || btype === 2) {
      let litTable: HuffmanTable;
      let distTable: HuffmanTable;
      if (btype === 1) {
        litTable = FIXED_LIT_TABLE;
        distTable = FIXED_DIST_TABLE;
      } else {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i++) {
          clLens[CODE_LEN_ORDER[i]] = readBits(3);
        }
        const clTable = buildHuffmanTable(clLens, 0, 19);
        const totalLens = hlit + hdist;
        const allLens = new Uint8Array(totalLens);
        let idx = 0;
        while (idx < totalLens) {
          const sym = decodeSymbol(clTable);
          if (sym < 16) {
            allLens[idx++] = sym;
          } else {
            let repeat = 0;
            let fill = 0;
            if (sym === 16) {
              if (idx === 0) throw new Error('Invalid code length repeat');
              fill = allLens[idx - 1];
              repeat = 3 + readBits(2);
            } else if (sym === 17) {
              repeat = 3 + readBits(3);
            } else {
              repeat = 11 + readBits(7);
            }
            while (repeat-- > 0 && idx < totalLens) {
              allLens[idx++] = fill;
            }
          }
        }
        litTable = buildHuffmanTable(allLens, 0, hlit);
        distTable = buildHuffmanTable(allLens, hlit, hdist);
      }

      while (true) {
        const sym = decodeSymbol(litTable);
        if (sym < 256) {
          ensureCap(1);
          out[outPos++] = sym;
        } else if (sym === 256) {
          break;
        } else {
          const lenIdx = sym - 257;
          if (lenIdx < 0 || lenIdx >= LENGTH_BASE.length) {
            throw new Error('Invalid DEFLATE length symbol');
          }
          const length = LENGTH_BASE[lenIdx] + readBits(LENGTH_EXTRA[lenIdx]);
          const distSym = decodeSymbol(distTable);
          if (distSym < 0 || distSym >= DIST_BASE.length) {
            throw new Error('Invalid DEFLATE distance symbol');
          }
          const distance = DIST_BASE[distSym] + readBits(DIST_EXTRA[distSym]);
          if (distance > outPos) {
            throw new Error('DEFLATE distance exceeds output buffer');
          }
          ensureCap(length);
          for (let k = 0; k < length; k++) {
            out[outPos] = out[outPos - distance];
            outPos++;
          }
        }
      }
    } else {
      throw new Error('Invalid DEFLATE block type');
    }
  } while (bfinal === 0);

  return out.subarray(0, outPos);
}

function readUint16LE(buf: Uint8Array, pos: number): number {
  return buf[pos] | (buf[pos + 1] << 8);
}

function readUint32LE(buf: Uint8Array, pos: number): number {
  return (
    (buf[pos] | (buf[pos + 1] << 8) | (buf[pos + 2] << 16) | (buf[pos + 3] << 24)) >>> 0
  );
}

function writeUint16LE(buf: Uint8Array, pos: number, val: number): void {
  buf[pos] = val & 0xff;
  buf[pos + 1] = (val >>> 8) & 0xff;
}

function writeUint32LE(buf: Uint8Array, pos: number, val: number): void {
  buf[pos] = val & 0xff;
  buf[pos + 1] = (val >>> 8) & 0xff;
  buf[pos + 2] = (val >>> 16) & 0xff;
  buf[pos + 3] = (val >>> 24) & 0xff;
}

export function unzipScriptsDataUrlSync(
  scriptsZip?: string | null
): Record<string, string> | undefined {
  if (!scriptsZip || typeof scriptsZip !== 'string') return undefined;
  const cached = unzipCache.get(scriptsZip);
  if (cached) return cloneGameScripts(cached);

  const payload = extractBase64Payload(scriptsZip);
  if (!payload) return undefined;

  try {
    const bytes = base64ToBytes(payload);
    if (bytes.length < 22) return undefined;

    // Locate End of Central Directory (PK\x05\x06)
    const minOffset = Math.max(0, bytes.length - 65557);
    let eocdPos = -1;
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x05 &&
        bytes[i + 3] === 0x06
      ) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos === -1) return undefined;

    const totalEntries = readUint16LE(bytes, eocdPos + 10);
    const cdSize = readUint32LE(bytes, eocdPos + 12);
    const cdOffset = readUint32LE(bytes, eocdPos + 16);
    if (cdOffset + cdSize > bytes.length) return undefined;

    const result: Record<string, string> = {};
    let cursor = cdOffset;
    for (let entryIdx = 0; entryIdx < totalEntries && cursor + 46 <= bytes.length; entryIdx++) {
      if (
        bytes[cursor] !== 0x50 ||
        bytes[cursor + 1] !== 0x4b ||
        bytes[cursor + 2] !== 0x01 ||
        bytes[cursor + 3] !== 0x02
      ) {
        break;
      }
      const method = readUint16LE(bytes, cursor + 10);
      const compSize = readUint32LE(bytes, cursor + 20);
      const uncompSize = readUint32LE(bytes, cursor + 24);
      const nameLen = readUint16LE(bytes, cursor + 28);
      const extraLen = readUint16LE(bytes, cursor + 30);
      const commentLen = readUint16LE(bytes, cursor + 32);
      const localHeaderOffset = readUint32LE(bytes, cursor + 42);

      const rawName = textDecoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
      cursor += 46 + nameLen + extraLen + commentLen;

      if (!rawName || rawName.endsWith('/')) continue;
      if (
        localHeaderOffset + 30 > bytes.length ||
        bytes[localHeaderOffset] !== 0x50 ||
        bytes[localHeaderOffset + 1] !== 0x4b ||
        bytes[localHeaderOffset + 2] !== 0x03 ||
        bytes[localHeaderOffset + 3] !== 0x04
      ) {
        continue;
      }

      const localNameLen = readUint16LE(bytes, localHeaderOffset + 26);
      const localExtraLen = readUint16LE(bytes, localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const dataEnd = dataStart + compSize;
      if (dataEnd > bytes.length) continue;

      const compressedSlice = bytes.subarray(dataStart, dataEnd);
      let fileBytes: Uint8Array;
      if (method === 0) {
        fileBytes = compressedSlice;
      } else if (method === 8) {
        fileBytes = inflateRawSync(compressedSlice, uncompSize);
      } else {
        continue;
      }

      const cleanName = rawName.replace(/\\/g, '/').replace(/^\/+/, '');
      if (cleanName) {
        result[cleanName] = textDecoder.decode(fileBytes);
      }
    }

    const normalized = cloneGameScripts(result);
    if (normalized) {
      cacheUnzipped(scriptsZip, normalized);
      return cloneGameScripts(normalized);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function packScriptsZipDataUrlSync(scripts?: Record<string, string>): string | undefined {
  const normalized = cloneGameScripts(scripts);
  if (!normalized) return undefined;

  const entries = Object.entries(normalized)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, code]) => {
      const nameBytes = textEncoder.encode(name);
      const dataBytes = textEncoder.encode(code);
      return {
        nameBytes,
        dataBytes,
        crc: crc32(dataBytes),
      };
    });

  let localTotal = 0;
  let cdTotal = 0;
  for (const e of entries) {
    localTotal += 30 + e.nameBytes.length + e.dataBytes.length;
    cdTotal += 46 + e.nameBytes.length;
  }

  const out = new Uint8Array(localTotal + cdTotal + 22);
  let pos = 0;
  const offsets: number[] = [];

  // Write Local File Headers + File Data (Method 0 STORE, UTF-8 flag 0x0800)
  for (const e of entries) {
    offsets.push(pos);
    out[pos] = 0x50;
    out[pos + 1] = 0x4b;
    out[pos + 2] = 0x03;
    out[pos + 3] = 0x04;
    writeUint16LE(out, pos + 4, 20); // version needed 2.0
    writeUint16LE(out, pos + 6, 0x0800); // UTF-8 filename flag
    writeUint16LE(out, pos + 8, 0); // STORE
    writeUint16LE(out, pos + 10, 0);
    writeUint16LE(out, pos + 12, 0);
    writeUint32LE(out, pos + 14, e.crc);
    writeUint32LE(out, pos + 18, e.dataBytes.length);
    writeUint32LE(out, pos + 22, e.dataBytes.length);
    writeUint16LE(out, pos + 26, e.nameBytes.length);
    writeUint16LE(out, pos + 28, 0);
    pos += 30;
    out.set(e.nameBytes, pos);
    pos += e.nameBytes.length;
    out.set(e.dataBytes, pos);
    pos += e.dataBytes.length;
  }

  const cdStart = pos;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    out[pos] = 0x50;
    out[pos + 1] = 0x4b;
    out[pos + 2] = 0x01;
    out[pos + 3] = 0x02;
    writeUint16LE(out, pos + 4, 20);
    writeUint16LE(out, pos + 6, 20);
    writeUint16LE(out, pos + 8, 0x0800);
    writeUint16LE(out, pos + 10, 0); // STORE
    writeUint16LE(out, pos + 12, 0);
    writeUint16LE(out, pos + 14, 0);
    writeUint32LE(out, pos + 16, e.crc);
    writeUint32LE(out, pos + 20, e.dataBytes.length);
    writeUint32LE(out, pos + 24, e.dataBytes.length);
    writeUint16LE(out, pos + 28, e.nameBytes.length);
    writeUint16LE(out, pos + 30, 0);
    writeUint16LE(out, pos + 32, 0);
    writeUint16LE(out, pos + 34, 0);
    writeUint16LE(out, pos + 36, 0);
    writeUint32LE(out, pos + 38, 0);
    writeUint32LE(out, pos + 42, offsets[i]);
    pos += 46;
    out.set(e.nameBytes, pos);
    pos += e.nameBytes.length;
  }

  // End of Central Directory
  out[pos] = 0x50;
  out[pos + 1] = 0x4b;
  out[pos + 2] = 0x05;
  out[pos + 3] = 0x06;
  writeUint16LE(out, pos + 4, 0);
  writeUint16LE(out, pos + 6, 0);
  writeUint16LE(out, pos + 8, entries.length);
  writeUint16LE(out, pos + 10, entries.length);
  writeUint32LE(out, pos + 12, cdTotal);
  writeUint32LE(out, pos + 16, cdStart);
  writeUint16LE(out, pos + 20, 0);

  const dataUrl = `${ZIP_DATA_URL_PREFIX}${bytesToBase64(out)}`;
  cacheUnzipped(dataUrl, normalized);
  return dataUrl;
}

export async function packScriptsZipDataUrl(
  scripts?: Record<string, string>
): Promise<string | undefined> {
  const normalized = cloneGameScripts(scripts);
  if (!normalized) return undefined;

  const zip = new JSZip();
  for (const [name, code] of Object.entries(normalized).sort(([a], [b]) => a.localeCompare(b))) {
    zip.file(name, code);
  }
  const base64 = await zip.generateAsync({
    type: 'base64',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const dataUrl = `${ZIP_DATA_URL_PREFIX}${base64}`;
  cacheUnzipped(dataUrl, normalized);
  return dataUrl;
}

export function resolveGameScripts(
  mapData?: { scriptsZip?: string; scripts?: Record<string, string> } | null
): Record<string, string> | undefined {
  if (!mapData) return undefined;
  if (mapData.scriptsZip) {
    const unpacked = unzipScriptsDataUrlSync(mapData.scriptsZip);
    if (unpacked) return unpacked;
  }
  return cloneGameScripts(mapData.scripts);
}
