/**
 * Pure zero-dependency TypeScript QR Code generator (ISO/IEC 18004)
 * Supports Byte mode, Error Correction Level L, Versions 2–8 (primary target V2–V6)
 * so every Canvas card can stamp a real, scannable QR code 100% offline.
 */

export interface QrMatrix {
  version: number;
  size: number;
  /** modules[row][col] === true means dark module */
  modules: boolean[][];
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignment: number[];
  versionBits?: number;
}

// ISO/IEC 18004 Error Correction Level L specs for Versions 2..8
const VERSION_SPECS: VersionSpec[] = [
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, alignment: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, alignment: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, alignment: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, alignment: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, alignment: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, ecPerBlock: 20, blocks: 2, alignment: [6, 22, 38], versionBits: 0x07c94 },
  { version: 8, size: 49, dataCodewords: 194, ecPerBlock: 24, blocks: 2, alignment: [6, 24, 42], versionBits: 0x085bc },
];

// GF(256) log/exp tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function selectVersion(byteLen: number): VersionSpec {
  // Byte mode overhead for V1-V9: 4-bit mode + 8-bit length = 12 bits -> 2 bytes headroom
  for (const spec of VERSION_SPECS) {
    if (byteLen + 2 <= spec.dataCodewords) {
      return spec;
    }
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function buildDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const maxPayload = spec.dataCodewords - 2;
  const payload = bytes.length > maxPayload ? bytes.subarray(0, maxPayload) : bytes;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator: 0100 (Byte mode)
  pushBits(0b0100, 4);
  // Character count (8 bits for versions 1..9)
  pushBits(payload.length, 8);
  // Payload bytes
  for (let i = 0; i < payload.length; i++) {
    pushBits(payload[i], 8);
  }
  // Terminator (up to 4 zero bits)
  const totalDataBits = spec.dataCodewords * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  pushBits(0, termLen);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = new Uint8Array(spec.dataCodewords);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) {
      byte = (byte << 1) | bits[i + b];
    }
    codewords[idx++] = byte;
  }

  // Pad alternating 0xEC and 0x11
  let toggle = true;
  while (idx < spec.dataCodewords) {
    codewords[idx++] = toggle ? 0xec : 0x11;
    toggle = !toggle;
  }

  return codewords;
}

function interleaveCodewords(data: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataPerBlock = Math.floor(spec.dataCodewords / spec.blocks);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];

  for (let b = 0; b < spec.blocks; b++) {
    const start = b * dataPerBlock;
    const block = data.subarray(start, start + dataPerBlock);
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, spec.ecPerBlock));
  }

  const total = spec.dataCodewords + spec.blocks * spec.ecPerBlock;
  const result = new Uint8Array(total);
  let out = 0;

  for (let i = 0; i < dataPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[out++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) {
      result[out++] = ecBlocks[b][i];
    }
  }
  return result;
}

function setFunctionModule(
  modules: boolean[][],
  isFunction: boolean[][],
  r: number,
  c: number,
  dark: boolean
): void {
  if (r < 0 || c < 0 || r >= modules.length || c >= modules.length) return;
  modules[r][c] = dark;
  isFunction[r][c] = true;
}

function drawFinderPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  top: number,
  left: number
): void {
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const r = top + dy;
      const c = left + dx;
      if (r < 0 || c < 0 || r >= modules.length || c >= modules.length) continue;
      const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      const dist = Math.max(Math.abs(dy - 3), Math.abs(dx - 3));
      const dark = inOuter && (dist === 0 || dist === 1 || dist === 3);
      setFunctionModule(modules, isFunction, r, c, dark);
    }
  }
}

function drawAlignmentPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
): void {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dy), Math.abs(dx));
      setFunctionModule(modules, isFunction, centerR + dy, centerC + dx, dist !== 1);
    }
  }
}

function computeFormatBits(mask: number): number {
  // ECC Level L = 01 (2 bits) + 3-bit mask
  const data = (0b01 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function writeFormatInfo(modules: boolean[][], isFunction: boolean[][], mask: number): void {
  const size = modules.length;
  const bits = computeFormatBits(mask);

  // Around top-left finder
  for (let i = 0; i <= 5; i++) {
    setFunctionModule(modules, isFunction, 8, i, ((bits >>> (14 - i)) & 1) === 1);
  }
  setFunctionModule(modules, isFunction, 8, 7, ((bits >>> 8) & 1) === 1);
  setFunctionModule(modules, isFunction, 8, 8, ((bits >>> 7) & 1) === 1);
  setFunctionModule(modules, isFunction, 7, 8, ((bits >>> 6) & 1) === 1);
  for (let i = 9; i < 15; i++) {
    setFunctionModule(modules, isFunction, 14 - i, 8, ((bits >>> (14 - i)) & 1) === 1);
  }

  // Bottom-left & top-right
  for (let i = 0; i < 7; i++) {
    setFunctionModule(modules, isFunction, size - 1 - i, 8, ((bits >>> (14 - i)) & 1) === 1);
  }
  for (let i = 7; i < 15; i++) {
    setFunctionModule(modules, isFunction, 8, size - 15 + i, ((bits >>> (14 - i)) & 1) === 1);
  }
}

function writeVersionInfo(modules: boolean[][], isFunction: boolean[][], versionBits: number): void {
  const size = modules.length;
  for (let i = 0; i < 18; i++) {
    const bit = ((versionBits >>> i) & 1) === 1;
    const a = Math.floor(i / 3);
    const b = size - 11 + (i % 3);
    setFunctionModule(modules, isFunction, a, b, bit);
    setFunctionModule(modules, isFunction, b, a, bit);
  }
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  // Rule 1: adjacent runs >= 5
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (color === modules[r][c + 1] && color === modules[r + 1][c] && color === modules[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark/light balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += k * 10;

  return penalty;
}

/**
 * Generates a scannable QR Code boolean matrix (Version 2–8, ECC Level L, Byte mode).
 */
export function generateQrMatrix(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text || 'https://mastervoca.vn');
  const spec = selectVersion(bytes.length);
  const size = spec.size;

  const dataCodewords = buildDataCodewords(bytes, spec);
  const allCodewords = interleaveCodewords(dataCodewords, spec);

  const baseModules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  // 1. Finder patterns + separators
  drawFinderPattern(baseModules, isFunction, 0, 0);
  drawFinderPattern(baseModules, isFunction, 0, size - 7);
  drawFinderPattern(baseModules, isFunction, size - 7, 0);

  // 2. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setFunctionModule(baseModules, isFunction, 6, i, dark);
    setFunctionModule(baseModules, isFunction, i, 6, dark);
  }

  // 3. Alignment patterns
  const centers = spec.alignment;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      const isCornerOverlap =
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0);
      if (!isCornerOverlap) {
        drawAlignmentPattern(baseModules, isFunction, centers[i], centers[j]);
      }
    }
  }

  // 4. Dark module
  setFunctionModule(baseModules, isFunction, size - 8, 8, true);

  // 5. Reserve format info + version info
  writeFormatInfo(baseModules, isFunction, 0);
  if (spec.versionBits !== undefined) {
    writeVersionInfo(baseModules, isFunction, spec.versionBits);
  }

  // 6. Place data bits in zig-zag order
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // skip vertical timing column
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunction[r][c]) {
          let bit = false;
          if (bitIdx < totalBits) {
            bit = ((allCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          baseModules[r][c] = bit;
        }
      }
    }
    upward = !upward;
  }

  // 7. Pick best mask (0..7)
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseModules.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunction[r][c] && maskCondition(mask, r, c)) {
          candidate[r][c] = !candidate[r][c];
        }
      }
    }
    writeFormatInfo(candidate, isFunction, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  // Ensure format info matches winning mask
  writeFormatInfo(bestModules, isFunction, bestMask);

  return {
    version: spec.version,
    size,
    modules: bestModules,
  };
}

/**
 * Draws a crisp, scannable QR code onto a 2D Canvas context (100% offline).
 */
export function drawQrToCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  fg = '#111113',
  bg = '#FFFFFF'
): QrMatrix {
  const matrix = generateQrMatrix(text);
  const quietZone = 2;
  const totalModules = matrix.size + quietZone * 2;
  const cell = size / totalModules;

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = fg;
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        const px = x + (c + quietZone) * cell;
        const py = y + (r + quietZone) * cell;
        // Tiny overlap avoids hairline gaps on fractional canvas scaling
        ctx.fillRect(px, py, Math.ceil(cell + 0.25), Math.ceil(cell + 0.25));
      }
    }
  }
  ctx.restore();

  return matrix;
}
