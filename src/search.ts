import type { CubieState } from './cube.ts';
import {
  buildTables,
  cornerPermOf,
  edgeAOf,
  edgeBOf,
  edgePermutationCoordinateFromParts,
  flipOf,
  permutationParity,
  sliceOf,
  twistOf,
  unrankPermutation,
  N_SLICE,
  N_SPERM,
  N_CCOMB,
  N_TWIST,
  PHASE2_MOVES,
  SLICE_TARGET_COMB,
  type Tables,
} from './tables.ts';

let tables: Tables | null = null;

export function initialiseSolver(): Tables {
  if (tables === null) tables = buildTables();
  return tables;
}

const IN_PHASE2 = new Uint8Array(18);
for (const move of PHASE2_MOVES) IN_PHASE2[move] = 1;

function canonicalMoves(moves: ArrayLike<number>): Int8Array[] {
  const out: Int8Array[] = [];
  for (let last = 0; last <= 6; last++) {
    const row: number[] = [];
    for (const move of moves) {
      const face = (move / 3) | 0;
      if (last === 6 || (face !== last && face !== last - 3)) row.push(move);
    }
    out.push(Int8Array.from(row));
  }
  return out;
}

const ALL_MOVES = Array.from({ length: 18 }, (_, move) => move);
const NEXT1 = canonicalMoves(ALL_MOVES);
const NEXT2 = canonicalMoves(PHASE2_MOVES);

export type SolveOptions = {
  maxLength?: number;
  nodeBudget?: number;
};

export type SolveResult = {
  moves: number[] | null;
  nodes: number;
  complete: boolean;
};

/**
 * Kociemba's two-phase decomposition, written directly over exact permutation coordinates.
 * The search is iterative-deepening depth-first and is metered only by expanded nodes;
 * nothing in it depends on the wall clock or on host-dependent ordering.
 */
export function solveTwoPhase(cube: CubieState, options: SolveOptions = {}): SolveResult {
  const T = initialiseSolver();
  const maxLength = options.maxLength ?? 22;
  const nodeBudget = options.nodeBudget ?? Number.POSITIVE_INFINITY;

  const flip0 = flipOf(cube);
  const twist0 = twistOf(cube);
  const sliceFull0 = sliceOf(cube);
  const slice0 = (sliceFull0 / N_SPERM) | 0;
  const corner0 = cornerPermOf(cube);
  const edgeA0 = edgeAOf(cube);
  const edgeB0 = edgeBOf(cube);

  const path = new Int8Array(80);
  let best: number[] | null = null;
  let bestLength = maxLength + 1;
  let spent = 0;
  let stopped = false;

  const distance1 = (flip: number, twist: number, slice: number): number => {
    const a = T.flipPrune[flip * N_SLICE + slice];
    const b = T.twistPrune[twist * N_SLICE + slice];
    const c = T.twistFlipPrune[flip * N_TWIST + twist];
    const ab = a > b ? a : b;
    return c > ab ? c : ab;
  };

  const distance2 = (corner: number, edge: number, slicePerm: number): number => {
    const a = T.cornerPrune[corner * N_SPERM + slicePerm];
    const b = T.edgePrune[edge * N_SPERM + slicePerm];
    const c = T.edgeCCombPrune[edge * N_CCOMB + T.cornerToCComb[corner]];
    const ab = a > b ? a : b;
    return c > ab ? c : ab;
  };

  // Depth-first bounded phase-2 search. Unlike exact-depth IDA*, reaching the solved
  // coordinates is accepted immediately even when moves remain in the bound. This is
  // deliberate: one pass can uncover a short finish without first proving every shorter
  // depth impossible. The return value is the absolute path length, or -1.
  function phase2(depth: number, bound: number, corner: number, edge: number, slicePerm: number, last: number): number {
    if (++spent > nodeBudget) {
      stopped = true;
      return -1;
    }
    const lower = distance2(corner, edge, slicePerm);
    if (lower === 0) return depth;
    if (bound === 0 || lower > bound) return -1;

    const next = NEXT2[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      path[depth] = move;
      const end = phase2(
        depth + 1,
        bound - 1,
        T.cornerMove[corner * 18 + move],
        T.edgePermMove[edge * 18 + move],
        T.slicePermMove[slicePerm * 18 + move],
        (move / 3) | 0,
      );
      if (end >= 0) return end;
      if (stopped) return -1;
    }
    return -1;
  }

  function startPhase2(phase1Length: number): void {
    let corner = corner0;
    let edgeA = edgeA0;
    let edgeB = edgeB0;
    let sliceFull = sliceFull0;
    for (let i = 0; i < phase1Length; i++) {
      const move = path[i];
      corner = T.cornerMove[corner * 18 + move];
      edgeA = T.edgeAMove[edgeA * 18 + move];
      edgeB = T.edgeBMove[edgeB * 18 + move];
      sliceFull = T.sliceMove[sliceFull * 18 + move];
    }

    const sliceComb = (sliceFull / N_SPERM) | 0;
    if (sliceComb !== SLICE_TARGET_COMB) throw new Error('internal error: phase-1 end is not in the slice subgroup');
    const slicePerm = sliceFull % N_SPERM;
    const cornerPermutation = unrankPermutation(corner, 8);
    const cornerParity = permutationParity(cornerPermutation);
    const sliceParity = permutationParity(unrankPermutation(slicePerm, 4));
    const edge = edgePermutationCoordinateFromParts(edgeA, edgeB, cornerParity ^ sliceParity);
    const last = phase1Length === 0 ? 6 : (path[phase1Length - 1] / 3) | 0;
    const minimum = distance2(corner, edge, slicePerm);

    let bound = bestLength - phase1Length - 1;
    while (bound >= minimum && !stopped) {
      const end = phase2(phase1Length, bound, corner, edge, slicePerm, last);
      if (end < 0) return;
      best = Array.from(path.subarray(0, end));
      bestLength = end;
      bound = end - phase1Length - 1;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    if (++spent > nodeBudget) {
      stopped = true;
      return;
    }
    const lower = distance1(flip, twist, slice);
    if (lower > togo) return;
    if (togo === 0) {
      if (lower === 0 && (depth === 0 || IN_PHASE2[path[depth - 1]] === 0)) startPhase2(depth);
      return;
    }

    const next = NEXT1[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      path[depth] = move;
      phase1(
        depth + 1,
        togo - 1,
        T.flipMove[flip * 18 + move],
        T.twistMove[twist * 18 + move],
        T.slicePosMove[slice * 18 + move],
        (move / 3) | 0,
      );
      if (stopped) return;
    }
  }

  for (let phase1Length = 0; phase1Length < bestLength && !stopped; phase1Length++) {
    phase1(0, phase1Length, flip0, twist0, slice0, 6);
  }

  return { moves: best, nodes: Math.min(spent, nodeBudget), complete: !stopped };
}
