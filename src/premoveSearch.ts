import {
  applyMoveInPlace,
  applyMoves,
  cloneState,
  faceletsToState,
  inverseState,
  invertMoves,
  isSolved,
  multiplyStates,
  simplifyMoves,
  solvedState,
  stateToFacelets,
  type CubieState,
} from './cube.ts';
import {
  IDENTITY_ROTATION,
  ROTATION_F_TO_U,
  ROTATION_R_TO_U,
  rotateFacelets,
  unrotateMoves,
} from './rotation.ts';
import { initialiseSolver } from './search.ts';
import {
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
} from './tables.ts';

const IN_PHASE2 = new Uint8Array(18);
for (const move of PHASE2_MOVES) IN_PHASE2[move] = 1;

function canonicalRows(moves: ArrayLike<number>): Int8Array[] {
  const rows: Int8Array[] = [];
  for (let last = 0; last <= 6; last++) {
    const row: number[] = [];
    for (const move of moves) {
      const face = (move / 3) | 0;
      if (last === 6 || (face !== last && face !== last - 3)) row.push(move);
    }
    rows.push(Int8Array.from(row));
  }
  return rows;
}

const ALL_MOVES = Array.from({ length: 18 }, (_, move) => move);
const NEXT1 = canonicalRows(ALL_MOVES);
const NEXT2 = canonicalRows(PHASE2_MOVES);

export type MultiSolveOptions = {
  maxLength?: number;
  probeBudget?: number;
  nodeBudget?: number;
  maxPreMoves?: number;
  verify?: boolean;
  preOrder?: 'layered' | 'deep';
};

export type MultiSolveResult = {
  moves: number[] | null;
  probes: number;
  nodes: number;
  variant: string;
  complete: boolean;
};

type Variant = {
  name: string;
  rotation: number;
  inverse: boolean;
  base: CubieState;
};

type Shared = {
  probes: number;
  nodes: number;
  probeBudget: number;
  nodeBudget: number;
  best: number[] | null;
  bestLength: number;
  bestVariant: string;
  stopped: boolean;
};

function transformedBase(cube: CubieState, rotation: number, inverse: boolean): CubieState {
  const source = inverse ? inverseState(cube) : cube;
  const rotated = rotateFacelets(stateToFacelets(source), rotation);
  const parsed = faceletsToState(rotated);
  if (parsed === null) throw new Error('internal rotation produced an illegal cube');
  return parsed;
}

/**
 * Multi-axis two-phase search with cyclic pre-moves. A pre-move sequence P left-multiplies
 * the cube; when Q solves that shifted state, Q followed by P solves the original one.
 * Trying a deterministic census of small P values exposes short cyclic rotations that a
 * plain two-phase decomposition cannot represent economically.
 */
export function solveMultiPhase(cube: CubieState, options: MultiSolveOptions = {}): MultiSolveResult {
  const T = initialiseSolver();
  const maxLength = options.maxLength ?? 22;
  const maxPreMoves = options.maxPreMoves ?? 3;
  const verify = options.verify ?? false;

  const variants: Variant[] = [
    { name: 'NUD', rotation: IDENTITY_ROTATION, inverse: false, base: transformedBase(cube, IDENTITY_ROTATION, false) },
    { name: 'NRL', rotation: ROTATION_R_TO_U, inverse: false, base: transformedBase(cube, ROTATION_R_TO_U, false) },
    { name: 'NFB', rotation: ROTATION_F_TO_U, inverse: false, base: transformedBase(cube, ROTATION_F_TO_U, false) },
    { name: 'IUD', rotation: IDENTITY_ROTATION, inverse: true, base: transformedBase(cube, IDENTITY_ROTATION, true) },
    { name: 'IRL', rotation: ROTATION_R_TO_U, inverse: true, base: transformedBase(cube, ROTATION_R_TO_U, true) },
    { name: 'IFB', rotation: ROTATION_F_TO_U, inverse: true, base: transformedBase(cube, ROTATION_F_TO_U, true) },
  ];

  const shared: Shared = {
    probes: 0,
    nodes: 0,
    probeBudget: options.probeBudget ?? Number.POSITIVE_INFINITY,
    nodeBudget: options.nodeBudget ?? Number.POSITIVE_INFINITY,
    best: null,
    bestLength: maxLength + 1,
    bestVariant: '',
    stopped: false,
  };

  const qpath = new Int8Array(80);
  const prePath = new Int8Array(16);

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

  function acceptSolution(variant: Variant, qLength: number, preLength: number): void {
    let moves: number[] = Array.from(qpath.subarray(0, qLength));
    for (let i = 0; i < preLength; i++) moves.push(prePath[i]);
    if (variant.inverse) moves = invertMoves(moves);
    moves = unrotateMoves(moves, variant.rotation);
    moves = simplifyMoves(moves);
    if (moves.length < shared.bestLength && (!verify || isSolved(applyMoves(cube, moves)))) {
      shared.best = moves;
      shared.bestLength = moves.length;
      shared.bestVariant = variant.name;
    }
  }

  function phase2(depth: number, bound: number, corner: number, edge: number, slicePerm: number, last: number): number {
    if (++shared.nodes > shared.nodeBudget) {
      shared.stopped = true;
      return -1;
    }
    const lower = distance2(corner, edge, slicePerm);
    if (lower === 0) return depth;
    if (bound === 0 || lower > bound) return -1;
    const next = NEXT2[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      qpath[depth] = move;
      const end = phase2(
        depth + 1,
        bound - 1,
        T.cornerMove[corner * 18 + move],
        T.edgePermMove[edge * 18 + move],
        T.slicePermMove[slicePerm * 18 + move],
        (move / 3) | 0,
      );
      if (end >= 0) return end;
      if (shared.stopped) return -1;
    }
    return -1;
  }

  function startPhase2(variant: Variant, start: { corner: number; edgeA: number; edgeB: number; sliceFull: number }, phase1Length: number, preLength: number): void {
    if (shared.probes >= shared.probeBudget) {
      shared.stopped = true;
      return;
    }
    shared.probes++;

    let corner = start.corner;
    let edgeA = start.edgeA;
    let edgeB = start.edgeB;
    let sliceFull = start.sliceFull;
    for (let i = 0; i < phase1Length; i++) {
      const move = qpath[i];
      corner = T.cornerMove[corner * 18 + move];
      edgeA = T.edgeAMove[edgeA * 18 + move];
      edgeB = T.edgeBMove[edgeB * 18 + move];
      sliceFull = T.sliceMove[sliceFull * 18 + move];
    }
    const sliceComb = (sliceFull / N_SPERM) | 0;
    if (sliceComb !== SLICE_TARGET_COMB) throw new Error('internal error: phase-1 end is outside G1');
    const slicePerm = sliceFull % N_SPERM;
    const cornerParity = permutationParity(unrankPermutation(corner, 8));
    const sliceParity = permutationParity(unrankPermutation(slicePerm, 4));
    const edge = edgePermutationCoordinateFromParts(edgeA, edgeB, cornerParity ^ sliceParity);
    const last = phase1Length === 0 ? 6 : (qpath[phase1Length - 1] / 3) | 0;
    const minimum = distance2(corner, edge, slicePerm);

    let bound = shared.bestLength - phase1Length - preLength - 1;
    while (bound >= minimum && !shared.stopped) {
      const end = phase2(phase1Length, bound, corner, edge, slicePerm, last);
      if (end < 0) return;
      acceptSolution(variant, end, preLength);
      bound = end - phase1Length - 1;
    }
  }

  function phase1(variant: Variant, start: { flip: number; twist: number; slice: number; corner: number; edgeA: number; edgeB: number; sliceFull: number }, depth: number, togo: number, flip: number, twist: number, slice: number, last: number, preLength: number): void {
    if (++shared.nodes > shared.nodeBudget) {
      shared.stopped = true;
      return;
    }
    const lower = distance1(flip, twist, slice);
    if (lower > togo) return;
    if (lower === 0 && togo < 5) {
      const nominalPhase1Length = depth + togo;
      const allowShorter = nominalPhase1Length === 7 && preLength !== 0;
      if ((togo === 0 || allowShorter) && (depth === 0 || IN_PHASE2[qpath[depth - 1]] === 0)) startPhase2(variant, start, depth, preLength);
      if (togo === 0) return;
    }
    if (togo === 0) return;
    const next = NEXT1[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      qpath[depth] = move;
      phase1(
        variant,
        start,
        depth + 1,
        togo - 1,
        T.flipMove[flip * 18 + move],
        T.twistMove[twist * 18 + move],
        T.slicePosMove[slice * 18 + move],
        (move / 3) | 0,
        preLength,
      );
      if (shared.stopped) return;
    }
  }

  function evaluateShifted(variant: Variant, preState: CubieState, phase1Length: number, preLength: number): void {
    const shifted = multiplyStates(preState, variant.base);
    const sliceFull = sliceOf(shifted);
    const start = {
      flip: flipOf(shifted),
      twist: twistOf(shifted),
      slice: (sliceFull / N_SPERM) | 0,
      corner: cornerPermOf(shifted),
      edgeA: edgeAOf(shifted),
      edgeB: edgeBOf(shifted),
      sliceFull,
    };
    phase1(variant, start, 0, phase1Length, start.flip, start.twist, start.slice, 6, preLength);
  }

  function enumeratePremoves(variant: Variant, preState: CubieState, depth: number, preLength: number, phase1Length: number, last: number): void {
    if (shared.stopped) return;
    if (depth === preLength) {
      evaluateShifted(variant, preState, phase1Length, preLength);
      return;
    }
    const next = NEXT1[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      const child = cloneState(preState);
      applyMoveInPlace(child, move);
      prePath[depth] = move;
      enumeratePremoves(variant, child, depth + 1, preLength, phase1Length, (move / 3) | 0);
      if (shared.stopped) return;
    }
  }

  function enumeratePremovesDeep(variant: Variant, preState: CubieState, preLength: number, length1: number, last: number): void {
    if (shared.stopped) return;
    evaluateShifted(variant, preState, length1 - preLength, preLength);
    if (shared.stopped || preLength + 7 >= length1 || preLength >= 20) return;

    const finalPreMove = preLength + 1 + 7 >= length1;
    const next = NEXT1[last];
    for (let i = 0; i < next.length; i++) {
      const move = next[i];
      if (finalPreMove && move !== 3 && move !== 6 && move !== 12 && move !== 15) continue;
      const child = cloneState(preState);
      applyMoveInPlace(child, move);
      prePath[preLength] = move;
      enumeratePremovesDeep(variant, child, preLength + 1, length1, (move / 3) | 0);
      if (shared.stopped) return;
    }
  }

  for (let length1 = 0; length1 < shared.bestLength && !shared.stopped; length1++) {
    for (const variant of variants) {
      if ((options.preOrder ?? 'layered') === 'deep') {
        enumeratePremovesDeep(variant, solvedState(), 0, length1, 6);
      } else {
        const preLimit = Math.min(maxPreMoves, Math.max(0, length1 - 7));
        for (let preLength = 0; preLength <= preLimit; preLength++) {
          const phase1Length = length1 - preLength;
          if (phase1Length < 0) continue;
          enumeratePremoves(variant, solvedState(), 0, preLength, phase1Length, 6);
          if (shared.stopped) break;
        }
      }
      if (shared.stopped) break;
    }
  }

  return {
    moves: shared.best,
    probes: Math.min(shared.probes, shared.probeBudget),
    nodes: Math.min(shared.nodes, shared.nodeBudget),
    variant: shared.bestVariant,
    complete: !shared.stopped,
  };
}
