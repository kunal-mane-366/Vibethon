const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = value;
    LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function mul(a: number, b: number) {
  if (!a || !b) return 0;
  return EXP[LOG[a] + LOG[b]];
}

const ECC_M: Record<number, { data: number; ecc: number; blocks: number[] }> = {
  1: { data: 16, ecc: 10, blocks: [16] },
  2: { data: 28, ecc: 16, blocks: [28] },
  3: { data: 44, ecc: 26, blocks: [44] },
  4: { data: 64, ecc: 18, blocks: [32, 32] },
  5: { data: 86, ecc: 24, blocks: [43, 43] },
  6: { data: 108, ecc: 16, blocks: [27, 27, 27, 27] },
  7: { data: 124, ecc: 18, blocks: [31, 31, 31, 31] },
  8: { data: 154, ecc: 22, blocks: [38, 38, 39, 39] },
  9: { data: 182, ecc: 22, blocks: [36, 36, 36, 37, 37] },
  10: { data: 216, ecc: 26, blocks: [43, 43, 43, 43, 44] },
};

const BYTE_CAPACITY: Record<number, number> = {
  1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 213,
};

const ALIGN: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

function generatorPoly(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function reedSolomon(data: number[], eccCount: number) {
  const gen = generatorPoly(eccCount);
  const ecc = new Array(eccCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ ecc[0];
    ecc.shift();
    ecc.push(0);
    if (!factor) continue;
    for (let i = 0; i < eccCount; i += 1) ecc[i] ^= mul(gen[i + 1], factor);
  }
  return ecc;
}

function chooseVersion(length: number) {
  for (let version = 1; version <= 10; version += 1) {
    if (length <= BYTE_CAPACITY[version]) return version;
  }
  throw new Error("Queue link is too long for the QR code.");
}

function encodeData(text: string, version: number) {
  const bytes = Array.from(Buffer.from(text, "utf8"));
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) push(byte, 8);
  const capacity = ECC_M[version].data * 8;
  const terminator = Math.min(4, capacity - bits.length);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((sum, bit) => (sum << 1) | bit, 0));
  }
  let pad = 0xec;
  while (data.length < ECC_M[version].data) {
    data.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }
  return data;
}

function interleave(data: number[], version: number) {
  const info = ECC_M[version];
  const blocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (const size of info.blocks) {
    const block = data.slice(offset, offset + size);
    offset += size;
    blocks.push(block);
    eccBlocks.push(reedSolomon(block, info.ecc));
  }
  const result: number[] = [];
  const maxData = Math.max(...info.blocks);
  for (let i = 0; i < maxData; i += 1) {
    for (const block of blocks) if (i < block.length) result.push(block[i]);
  }
  for (let i = 0; i < info.ecc; i += 1) {
    for (const block of eccBlocks) result.push(block[i]);
  }
  return result;
}

function sizeOf(version: number) {
  return 21 + (version - 1) * 4;
}

function reservedMap(version: number) {
  const size = sizeOf(version);
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));
  const mark = (row: number, col: number) => {
    if (row >= 0 && col >= 0 && row < size && col < size) reserved[row][col] = true;
  };
  const finder = (row: number, col: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) mark(row + r, col + c);
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  for (let i = 0; i < size; i += 1) {
    mark(6, i);
    mark(i, 6);
  }
  for (const row of ALIGN[version]) {
    for (const col of ALIGN[version]) {
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) mark(row + r, col + c);
      }
    }
  }
  for (let i = 0; i < 9; i += 1) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = 0; i < 8; i += 1) {
    mark(8, size - 1 - i);
    mark(size - 1 - i, 8);
  }
  mark(size - 8, 8);
  if (version >= 7) {
    for (let i = 0; i < 6; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        mark(i, size - 11 + j);
        mark(size - 11 + j, i);
      }
    }
  }
  return reserved;
}

function setFinder(modules: number[][], row: number, col: number) {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const edge = r === 0 || c === 0 || r === 6 || c === 6;
      const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      modules[row + r][col + c] = edge || center ? 1 : 0;
    }
  }
}

function placePatterns(modules: number[][], version: number) {
  const size = modules.length;
  setFinder(modules, 0, 0);
  setFinder(modules, 0, size - 7);
  setFinder(modules, size - 7, 0);
  for (let i = 8; i < size - 8; i += 1) {
    modules[6][i] = i % 2 === 0 ? 1 : 0;
    modules[i][6] = i % 2 === 0 ? 1 : 0;
  }
  for (const row of ALIGN[version]) {
    for (const col of ALIGN[version]) {
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const edge = Math.max(Math.abs(r), Math.abs(c));
          modules[row + r][col + c] = edge === 1 ? 0 : 1;
        }
      }
    }
  }
  modules[size - 8][8] = 1;
}

function maskBit(mask: number, row: number, col: number) {
  switch (mask) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function formatBits(mask: number) {
  const data = (0b00 << 3) | mask; // ECC M is 00
  let bits = data << 10;
  const generator = 0b10100110111;
  for (let i = 14; i >= 10; i -= 1) {
    if ((bits >> i) & 1) bits ^= generator << (i - 10);
  }
  return ((data << 10) | bits) ^ 0b101010000010010;
}

function placeFormat(modules: number[][], mask: number) {
  const size = modules.length;
  const bits = formatBits(mask);
  const positionsA = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const positionsB = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i += 1) {
    const bit = (bits >> (14 - i)) & 1;
    modules[positionsA[i][0]][positionsA[i][1]] = bit;
    modules[positionsB[i][0]][positionsB[i][1]] = bit;
  }
}

function penalty(modules: number[][]) {
  const size = modules.length;
  let score = 0;
  for (let row = 0; row < size; row += 1) {
    let run = 1;
    for (let col = 1; col < size; col += 1) {
      if (modules[row][col] === modules[row][col - 1]) run += 1;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  }
  for (let col = 0; col < size; col += 1) {
    let run = 1;
    for (let row = 1; row < size; row += 1) {
      if (modules[row][col] === modules[row - 1][col]) run += 1;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    if (run >= 5) score += run - 2;
  }
  let dark = 0;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      dark += modules[row][col];
      if (row < size - 1 && col < size - 1) {
        const value = modules[row][col];
        if (value === modules[row][col + 1] && value === modules[row + 1][col] && value === modules[row + 1][col + 1]) score += 3;
      }
    }
  }
  const ratio = Math.abs(Math.floor((dark * 100) / (size * size) / 5) - 10);
  score += ratio * 10;
  return score;
}

export function qrSvg(text: string) {
  const version = chooseVersion(Buffer.byteLength(text, "utf8"));
  const data = interleave(encodeData(text, version), version);
  const size = sizeOf(version);
  const reserved = reservedMap(version);
  const base = Array.from({ length: size }, () => Array(size).fill(0));
  placePatterns(base, version);

  const bits: number[] = [];
  for (const byte of data) {
    for (let i = 7; i >= 0; i -= 1) bits.push((byte >> i) & 1);
  }

  let best = base;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    const modules = base.map((row) => row.slice());
    let index = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      for (let i = 0; i < size; i += 1) {
        const row = upward ? size - 1 - i : i;
        for (const current of [col, col - 1]) {
          if (reserved[row][current]) continue;
          const bit = index < bits.length ? bits[index] : 0;
          index += 1;
          modules[row][current] = maskBit(mask, row, current) ? bit ^ 1 : bit;
        }
      }
      upward = !upward;
    }
    placeFormat(modules, mask);
    const score = penalty(modules);
    if (score < bestScore) {
      bestScore = score;
      best = modules;
    }
  }

  const quiet = 4;
  const scale = 6;
  const dim = (size + quiet * 2) * scale;
  let rects = "";
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (best[row][col]) {
        rects += `<rect x="${(col + quiet) * scale}" y="${(row + quiet) * scale}" width="${scale}" height="${scale}" />`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim}" height="${dim}" role="img" aria-label="QR code for the queue status link"><rect width="100%" height="100%" fill="#fff"/> <g fill="#0f261e">${rects}</g></svg>`;
}
