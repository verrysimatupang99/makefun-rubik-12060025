import { BASIC, solvedState, multiplyCornersInPlace, multiplyEdgesInPlace, type CubieState } from './cube.ts';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_SLICE_FULL = 11880;
export const N_CPERM = 40320;
export const N_EPERM = 40320;
export const N_SPERM = 24;
export const N_PART3 = 1320;
export const N_CCOMB = 140;

export const PHASE2_MOVES = Uint8Array.of(0, 1, 2, 4, 7, 9, 10, 11, 13, 16);

const FACT = new Uint32Array(13);
FACT[0] = 1;
for (let i = 1; i < FACT.length; i++) FACT[i] = FACT[i - 1] * i;

const CHOOSE: number[][] = Array.from({ length: 13 }, () => new Array<number>(13).fill(0));
for (let n = 0; n <= 12; n++) {
  CHOOSE[n][0] = 1;
  for (let k = 1; k <= n; k++) CHOOSE[n][k] = CHOOSE[n - 1][k - 1] + CHOOSE[n - 1][k];
}

export function rankCombination(positions: ArrayLike<number>, k: number): number {
  let rank = 0;
  for (let i = 0; i < k; i++) rank += CHOOSE[positions[i]][i + 1];
  return rank;
}

export function unrankCombination(rank: number, n: number, k: number): Uint8Array {
  const out = new Uint8Array(k);
  for (let i = k; i >= 1; i--) {
    let x = n - 1;
    while (CHOOSE[x][i] > rank) x--;
    out[i - 1] = x;
    rank -= CHOOSE[x][i];
  }
  return out;
}

export function rankPermutation(values: ArrayLike<number>): number {
  const n = values.length;
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (values[j] < values[i]) smaller++;
    rank = rank * (n - i) + smaller;
  }
  return rank;
}

export function unrankPermutation(rank: number, n: number): Uint8Array {
  const digits = new Uint8Array(n);
  for (let i = n - 1; i >= 0; i--) {
    digits[i] = rank % (n - i);
    rank = (rank / (n - i)) | 0;
  }
  const available: number[] = [];
  for (let i = 0; i < n; i++) available.push(i);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = available.splice(digits[i], 1)[0];
  return out;
}

export function permutationParity(values: ArrayLike<number>): number {
  let inversions = 0;
  for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) if (values[i] > values[j]) inversions++;
  return inversions & 1;
}

export function cornerCombinationOfPermutation(cp: ArrayLike<number>): number {
  const positions = new Uint8Array(4);
  let count = 0;
  for (let pos = 0; pos < 8; pos++) if (cp[pos] < 4) positions[count++] = pos;
  return rankCombination(positions, 4) * 2 + permutationParity(cp);
}

export function cornerCombinationOfCoordinate(cornerCoord: number): number {
  return cornerCombinationOfPermutation(unrankPermutation(cornerCoord, 8));
}

function setCornerCombinationRepresentative(c: CubieState, coord: number): void {
  const positions = unrankCombination((coord / 2) | 0, 8, 4);
  const upper = new Uint8Array(8);
  for (let i = 0; i < 4; i++) upper[positions[i]] = 1;
  const permutation = new Uint8Array(8);
  let hi = 4;
  let lo = 0;
  for (let pos = 0; pos < 8; pos++) permutation[pos] = upper[pos] === 1 ? lo++ : hi++;
  if (permutationParity(permutation) !== (coord & 1)) {
    // The canonical fill order already determines one parity. Swapping two lower corners
    // flips it without changing the position combination, giving the other representative.
    const a = positions[0];
    const b = positions[1];
    const t = permutation[a];
    permutation[a] = permutation[b];
    permutation[b] = t;
  }
  c.cp.set(permutation);
}

export function twistOf(c: CubieState): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + c.co[i];
  return v;
}

export function setTwist(c: CubieState, value: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const x = value % 3;
    value = (value / 3) | 0;
    c.co[i] = x;
    sum += x;
  }
  c.co[7] = (3 - (sum % 3)) % 3;
}

export function flipOf(c: CubieState): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = v * 2 + c.eo[i];
  return v;
}

export function setFlip(c: CubieState, value: number): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    const x = value & 1;
    value >>= 1;
    c.eo[i] = x;
    sum += x;
  }
  c.eo[11] = sum & 1;
}

function subsetCoordinate(c: CubieState, labels: readonly number[]): number {
  const k = labels.length;
  const wanted = new Int16Array(12).fill(-1);
  for (let i = 0; i < k; i++) wanted[labels[i]] = i;
  const positions = new Uint8Array(k);
  const order = new Uint8Array(k);
  let count = 0;
  for (let pos = 0; pos < 12; pos++) {
    const which = wanted[c.ep[pos]];
    if (which >= 0) {
      positions[count] = pos;
      order[count] = which;
      count++;
    }
  }
  return rankCombination(positions, k) * FACT[k] + rankPermutation(order);
}

function setSubsetCoordinate(c: CubieState, labels: readonly number[], coord: number): void {
  const k = labels.length;
  const permRank = coord % FACT[k];
  const combRank = (coord / FACT[k]) | 0;
  const positions = unrankCombination(combRank, 12, k);
  const order = unrankPermutation(permRank, k);
  c.ep.fill(255);
  for (let i = 0; i < k; i++) c.ep[positions[i]] = labels[order[i]];
}

const SLICE_LABELS = Uint8Array.of(8, 9, 10, 11);
const EDGE_A_LABELS = Uint8Array.of(0, 1, 2);
const EDGE_B_LABELS = Uint8Array.of(3, 4, 5);

// The slice coordinate is rotated by one combination class so that the solved positions
// (8, 9, 10, 11), whose raw combinadic rank is 494, are coordinate zero. Zero is the
// phase-1 goal and the root of every pruning breadth-first search below.
export function sliceOf(c: CubieState): number {
  const raw = subsetCoordinate(c, SLICE_LABELS);
  const comb = (raw / FACT[4]) | 0;
  return ((comb + 1) % N_SLICE) * FACT[4] + (raw % FACT[4]);
}

export function setSlice(c: CubieState, x: number): void {
  const comb = (x / FACT[4]) | 0;
  const rawComb = (comb + N_SLICE - 1) % N_SLICE;
  setSubsetCoordinate(c, SLICE_LABELS, rawComb * FACT[4] + (x % FACT[4]));
}
export const edgeAOf = (c: CubieState): number => subsetCoordinate(c, EDGE_A_LABELS);
export const setEdgeA = (c: CubieState, x: number): void => setSubsetCoordinate(c, EDGE_A_LABELS, x);
export const edgeBOf = (c: CubieState): number => subsetCoordinate(c, EDGE_B_LABELS);
export const setEdgeB = (c: CubieState, x: number): void => setSubsetCoordinate(c, EDGE_B_LABELS, x);

export function cornerPermOf(c: CubieState): number {
  return rankPermutation(c.cp);
}

export function setCornerPerm(c: CubieState, x: number): void {
  c.cp.set(unrankPermutation(x, 8));
}

export function edgePermOf(c: CubieState): number {
  return rankPermutation(c.ep.subarray(0, 8));
}

export function setEdgePerm(c: CubieState, x: number): void {
  c.ep.fill(255);
  c.ep.set(unrankPermutation(x, 8), 0);
  c.ep.set(Uint8Array.of(8, 9, 10, 11), 8);
}

function subsetPositionsAndOrder(coord: number, k: number): { positions: Uint8Array; order: Uint8Array } {
  return {
    positions: unrankCombination((coord / FACT[k]) | 0, 12, k),
    order: unrankPermutation(coord % FACT[k], k),
  };
}

export function edgePermutationCoordinateFromParts(aCoord: number, bCoord: number, edgeParity: number): number {
  const edgeAt = new Int16Array(12).fill(-1);
  const a = subsetPositionsAndOrder(aCoord, 3);
  for (let i = 0; i < 3; i++) edgeAt[a.positions[i]] = EDGE_A_LABELS[a.order[i]];
  const b = subsetPositionsAndOrder(bCoord, 3);
  for (let i = 0; i < 3; i++) edgeAt[b.positions[i]] = EDGE_B_LABELS[b.order[i]];

  const used = new Uint8Array(8);
  const arrangement = new Uint8Array(8);
  for (let pos = 0; pos < 8; pos++) {
    const edge = edgeAt[pos];
    if (edge >= 0) {
      arrangement[pos] = edge;
      used[edge] = 1;
    }
  }
  const freePositions: number[] = [];
  for (let pos = 0; pos < 8; pos++) if (edgeAt[pos] < 0) freePositions.push(pos);
  if (freePositions.length !== 2 || used[6] !== 0 || used[7] !== 0) throw new Error('phase-1 boundary does not hold the U/D edges');

  for (const swap of [0, 1]) {
    arrangement[freePositions[0]] = swap === 0 ? 6 : 7;
    arrangement[freePositions[1]] = swap === 0 ? 7 : 6;
    if (permutationParity(arrangement) === edgeParity) return rankPermutation(arrangement);
  }
  throw new Error('corner/edge parity cannot be reconciled');
}

export const SLICE_TARGET_COMB = 0;

export type Tables = {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  slicePosMove: Uint16Array;
  slicePermMove: Uint16Array;
  cornerMove: Uint16Array;
  edgeAMove: Uint16Array;
  edgeBMove: Uint16Array;
  edgePermMove: Uint16Array;
  cornerToCComb: Uint8Array;
  ccombMove: Uint16Array;
  flipPrune: Uint8Array;
  twistPrune: Uint8Array;
  twistFlipPrune: Uint8Array;
  cornerPrune: Uint8Array;
  edgePrune: Uint8Array;
  edgeCCombPrune: Uint8Array;
  maxFlip: number;
  maxTwist: number;
  maxTwistFlip: number;
  maxCorner: number;
  maxEdge: number;
  maxEdgeCComb: number;
};

function buildMoveTable(size: number, setCoord: (c: CubieState, x: number) => void, getCoord: (c: CubieState) => number, corners: boolean): Uint16Array {
  const table = new Uint16Array(size * 18);
  const c = solvedState();
  for (let coord = 0; coord < size; coord++) {
    setCoord(c, coord);
    for (let face = 0; face < 6; face++) {
      for (let power = 0; power < 3; power++) {
        if (corners) multiplyCornersInPlace(c, BASIC[face]);
        else multiplyEdgesInPlace(c, BASIC[face]);
        table[coord * 18 + face * 3 + power] = getCoord(c);
      }
      if (corners) multiplyCornersInPlace(c, BASIC[face]);
      else multiplyEdgesInPlace(c, BASIC[face]);
    }
  }
  return table;
}

function finishPruning(table: Uint8Array, frontier: Uint32Array, next: Uint32Array, expand: (frontier: Uint32Array, count: number, next: Uint32Array, table: Uint8Array, depth: number) => number, size: number): { table: Uint8Array; maxDepth: number } {
  let count = 1;
  let filled = 1;
  let depth = 0;
  frontier[0] = 0;
  table[0] = 0;
  while (count !== 0 && filled < size) {
    const added = expand(frontier, count, next, table, depth);
    const swap = frontier;
    frontier = next;
    next = swap;
    count = added;
    filled += added;
    depth++;
  }
  return { table, maxDepth: depth };
}

function buildFlipSlicePruning(factorMove: Uint16Array, slicePosMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const factorN = N_SLICE;
  const size = N_FLIP * N_SLICE;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const slice = coord % N_SLICE;
      const factorBase = ((coord / N_SLICE) | 0) * 18;
      const sliceBase = slice * 18;
      {
        const to = factorMove[factorBase + 0] * N_SLICE + slicePosMove[sliceBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 1] * N_SLICE + slicePosMove[sliceBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 2] * N_SLICE + slicePosMove[sliceBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 3] * N_SLICE + slicePosMove[sliceBase + 3];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 4] * N_SLICE + slicePosMove[sliceBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 5] * N_SLICE + slicePosMove[sliceBase + 5];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 6] * N_SLICE + slicePosMove[sliceBase + 6];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 7] * N_SLICE + slicePosMove[sliceBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 8] * N_SLICE + slicePosMove[sliceBase + 8];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 9] * N_SLICE + slicePosMove[sliceBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 10] * N_SLICE + slicePosMove[sliceBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 11] * N_SLICE + slicePosMove[sliceBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 12] * N_SLICE + slicePosMove[sliceBase + 12];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 13] * N_SLICE + slicePosMove[sliceBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 14] * N_SLICE + slicePosMove[sliceBase + 14];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 15] * N_SLICE + slicePosMove[sliceBase + 15];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 16] * N_SLICE + slicePosMove[sliceBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 17] * N_SLICE + slicePosMove[sliceBase + 17];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

function buildTwistSlicePruning(factorMove: Uint16Array, slicePosMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const factorN = N_SLICE;
  const size = N_TWIST * N_SLICE;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const slice = coord % N_SLICE;
      const factorBase = ((coord / N_SLICE) | 0) * 18;
      const sliceBase = slice * 18;
      {
        const to = factorMove[factorBase + 0] * N_SLICE + slicePosMove[sliceBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 1] * N_SLICE + slicePosMove[sliceBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 2] * N_SLICE + slicePosMove[sliceBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 3] * N_SLICE + slicePosMove[sliceBase + 3];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 4] * N_SLICE + slicePosMove[sliceBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 5] * N_SLICE + slicePosMove[sliceBase + 5];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 6] * N_SLICE + slicePosMove[sliceBase + 6];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 7] * N_SLICE + slicePosMove[sliceBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 8] * N_SLICE + slicePosMove[sliceBase + 8];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 9] * N_SLICE + slicePosMove[sliceBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 10] * N_SLICE + slicePosMove[sliceBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 11] * N_SLICE + slicePosMove[sliceBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 12] * N_SLICE + slicePosMove[sliceBase + 12];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 13] * N_SLICE + slicePosMove[sliceBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 14] * N_SLICE + slicePosMove[sliceBase + 14];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 15] * N_SLICE + slicePosMove[sliceBase + 15];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 16] * N_SLICE + slicePosMove[sliceBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 17] * N_SLICE + slicePosMove[sliceBase + 17];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

function buildCornerSlicePruning(factorMove: Uint16Array, slicePermMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const factorN = N_SPERM;
  const size = N_CPERM * N_SPERM;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const slice = coord % N_SPERM;
      const factorBase = ((coord / N_SPERM) | 0) * 18;
      const sliceBase = slice * 18;
      {
        const to = factorMove[factorBase + 0] * N_SPERM + slicePermMove[sliceBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 1] * N_SPERM + slicePermMove[sliceBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 2] * N_SPERM + slicePermMove[sliceBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 4] * N_SPERM + slicePermMove[sliceBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 7] * N_SPERM + slicePermMove[sliceBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 9] * N_SPERM + slicePermMove[sliceBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 10] * N_SPERM + slicePermMove[sliceBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 11] * N_SPERM + slicePermMove[sliceBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 13] * N_SPERM + slicePermMove[sliceBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 16] * N_SPERM + slicePermMove[sliceBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

function buildEdgeSlicePruning(factorMove: Uint16Array, slicePermMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const factorN = N_SPERM;
  const size = N_EPERM * N_SPERM;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const slice = coord % N_SPERM;
      const factorBase = ((coord / N_SPERM) | 0) * 18;
      const sliceBase = slice * 18;
      {
        const to = factorMove[factorBase + 0] * N_SPERM + slicePermMove[sliceBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 1] * N_SPERM + slicePermMove[sliceBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 2] * N_SPERM + slicePermMove[sliceBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 4] * N_SPERM + slicePermMove[sliceBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 7] * N_SPERM + slicePermMove[sliceBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 9] * N_SPERM + slicePermMove[sliceBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 10] * N_SPERM + slicePermMove[sliceBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 11] * N_SPERM + slicePermMove[sliceBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 13] * N_SPERM + slicePermMove[sliceBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = factorMove[factorBase + 16] * N_SPERM + slicePermMove[sliceBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

function buildTwistFlipPruning(flipMove: Uint16Array, twistMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const size = N_FLIP * N_TWIST;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const twist = coord % N_TWIST;
      const flip = ((coord / N_TWIST) | 0) * 18;
      const twistBase = twist * 18;
      {
        const to = flipMove[flip + 0] * N_TWIST + twistMove[twistBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 1] * N_TWIST + twistMove[twistBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 2] * N_TWIST + twistMove[twistBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 3] * N_TWIST + twistMove[twistBase + 3];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 4] * N_TWIST + twistMove[twistBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 5] * N_TWIST + twistMove[twistBase + 5];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 6] * N_TWIST + twistMove[twistBase + 6];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 7] * N_TWIST + twistMove[twistBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 8] * N_TWIST + twistMove[twistBase + 8];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 9] * N_TWIST + twistMove[twistBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 10] * N_TWIST + twistMove[twistBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 11] * N_TWIST + twistMove[twistBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 12] * N_TWIST + twistMove[twistBase + 12];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 13] * N_TWIST + twistMove[twistBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 14] * N_TWIST + twistMove[twistBase + 14];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 15] * N_TWIST + twistMove[twistBase + 15];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 16] * N_TWIST + twistMove[twistBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = flipMove[flip + 17] * N_TWIST + twistMove[twistBase + 17];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

function buildEdgeCCombPruning(edgeMove: Uint16Array, ccombMove: Uint16Array): { table: Uint8Array; maxDepth: number } {
  const size = N_EPERM * N_CCOMB;
  const table = new Uint8Array(size).fill(255);
  return finishPruning(table, new Uint32Array(size), new Uint32Array(size), (frontier, count, next, dist, depth) => {
    let nextCount = 0;
    const target = depth + 1;
    for (let fi = 0; fi < count; fi++) {
      const coord = frontier[fi];
      const ccomb = coord % N_CCOMB;
      const edgeBase = ((coord / N_CCOMB) | 0) * 18;
      const ccombBase = ccomb * 18;
      {
        const to = edgeMove[edgeBase + 0] * N_CCOMB + ccombMove[ccombBase + 0];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 1] * N_CCOMB + ccombMove[ccombBase + 1];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 2] * N_CCOMB + ccombMove[ccombBase + 2];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 4] * N_CCOMB + ccombMove[ccombBase + 4];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 7] * N_CCOMB + ccombMove[ccombBase + 7];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 9] * N_CCOMB + ccombMove[ccombBase + 9];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 10] * N_CCOMB + ccombMove[ccombBase + 10];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 11] * N_CCOMB + ccombMove[ccombBase + 11];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 13] * N_CCOMB + ccombMove[ccombBase + 13];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
      {
        const to = edgeMove[edgeBase + 16] * N_CCOMB + ccombMove[ccombBase + 16];
        if (dist[to] === 255) {
          dist[to] = target;
          next[nextCount++] = to;
        }
      }
    }
    return nextCount;
  }, size);
}

export function buildTables(): Tables {
  const twistMove = buildMoveTable(N_TWIST, setTwist, twistOf, true);
  const flipMove = buildMoveTable(N_FLIP, setFlip, flipOf, false);
  const sliceMove = buildMoveTable(N_SLICE_FULL, setSlice, sliceOf, false);
  const cornerMove = buildMoveTable(N_CPERM, setCornerPerm, cornerPermOf, true);
  const edgeAMove = buildMoveTable(N_PART3, setEdgeA, edgeAOf, false);
  const edgeBMove = buildMoveTable(N_PART3, setEdgeB, edgeBOf, false);
  const edgePermMove = buildMoveTable(N_EPERM, setEdgePerm, edgePermOf, false);
  const ccombMove = buildMoveTable(
    N_CCOMB,
    setCornerCombinationRepresentative,
    (c) => cornerCombinationOfPermutation(c.cp),
    true,
  );
  const cornerToCComb = new Uint8Array(N_CPERM);
  for (let coord = 0; coord < N_CPERM; coord++) cornerToCComb[coord] = cornerCombinationOfCoordinate(coord);

  const slicePosMove = new Uint16Array(N_SLICE * 18);
  for (let slice = 0; slice < N_SLICE; slice++) {
    for (let move = 0; move < 18; move++) {
      slicePosMove[slice * 18 + move] = (sliceMove[(slice * N_SPERM) * 18 + move] / N_SPERM) | 0;
    }
  }

  const slicePermMove = new Uint16Array(N_SPERM * 18);
  for (let perm = 0; perm < N_SPERM; perm++) {
    for (let move = 0; move < 18; move++) {
      slicePermMove[perm * 18 + move] = sliceMove[(SLICE_TARGET_COMB * N_SPERM + perm) * 18 + move] % N_SPERM;
    }
  }

  const flipPruneBuild = buildFlipSlicePruning(flipMove, slicePosMove);
  const twistPruneBuild = buildTwistSlicePruning(twistMove, slicePosMove);
  const twistFlipPruneBuild = buildTwistFlipPruning(flipMove, twistMove);
  const cornerPruneBuild = buildCornerSlicePruning(cornerMove, slicePermMove);
  const edgePruneBuild = buildEdgeSlicePruning(edgePermMove, slicePermMove);
  const edgeCCombPruneBuild = buildEdgeCCombPruning(edgePermMove, ccombMove);

  return {
    twistMove,
    flipMove,
    sliceMove,
    slicePosMove,
    slicePermMove,
    cornerMove,
    edgeAMove,
    edgeBMove,
    edgePermMove,
    cornerToCComb,
    ccombMove,
    flipPrune: flipPruneBuild.table,
    twistPrune: twistPruneBuild.table,
    twistFlipPrune: twistFlipPruneBuild.table,
    cornerPrune: cornerPruneBuild.table,
    edgePrune: edgePruneBuild.table,
    edgeCCombPrune: edgeCCombPruneBuild.table,
    maxFlip: flipPruneBuild.maxDepth,
    maxTwist: twistPruneBuild.maxDepth,
    maxTwistFlip: twistFlipPruneBuild.maxDepth,
    maxCorner: cornerPruneBuild.maxDepth,
    maxEdge: edgePruneBuild.maxDepth,
    maxEdgeCComb: edgeCCombPruneBuild.maxDepth,
  };
}
