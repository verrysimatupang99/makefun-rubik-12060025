export const FACES = 'URFDLB';

export type CubieState = {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
};

export function solvedState(): CubieState {
  return {
    cp: Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7),
    co: new Uint8Array(8),
    ep: Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11),
    eo: new Uint8Array(12),
  };
}

export function cloneState(c: CubieState): CubieState {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

const facelet = (face: string, cell: number): number => 9 * FACES.indexOf(face) + cell - 1;

const CORNER_FACELETS: readonly (readonly number[])[] = [
  [facelet('U', 9), facelet('R', 1), facelet('F', 3)],
  [facelet('U', 7), facelet('F', 1), facelet('L', 3)],
  [facelet('U', 1), facelet('L', 1), facelet('B', 3)],
  [facelet('U', 3), facelet('B', 1), facelet('R', 3)],
  [facelet('D', 3), facelet('F', 9), facelet('R', 7)],
  [facelet('D', 1), facelet('L', 9), facelet('F', 7)],
  [facelet('D', 7), facelet('B', 9), facelet('L', 7)],
  [facelet('D', 9), facelet('R', 9), facelet('B', 7)],
];

const EDGE_FACELETS: readonly (readonly number[])[] = [
  [facelet('U', 6), facelet('R', 2)],
  [facelet('U', 8), facelet('F', 2)],
  [facelet('U', 4), facelet('L', 2)],
  [facelet('U', 2), facelet('B', 2)],
  [facelet('D', 6), facelet('R', 8)],
  [facelet('D', 2), facelet('F', 8)],
  [facelet('D', 4), facelet('L', 8)],
  [facelet('D', 8), facelet('B', 8)],
  [facelet('F', 6), facelet('R', 4)],
  [facelet('F', 4), facelet('L', 6)],
  [facelet('B', 6), facelet('L', 4)],
  [facelet('B', 4), facelet('R', 6)],
];

const CORNER_LABELS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_LABELS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Quarter-turn definitions in the same cubie numbering as the facelet tables above.
// Each row is one clockwise turn of U, R, F, D, L or B as seen from outside that face.
export const BASIC: readonly { cp: readonly number[]; co: readonly number[]; ep: readonly number[]; eo: readonly number[] }[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

const CORNER_SCRATCH_P = new Uint8Array(8);
const CORNER_SCRATCH_O = new Uint8Array(8);
const EDGE_SCRATCH_P = new Uint8Array(12);
const EDGE_SCRATCH_O = new Uint8Array(12);

export function multiplyCornersInPlace(c: CubieState, move: { cp: readonly number[]; co: readonly number[] }): void {
  CORNER_SCRATCH_P.set(c.cp);
  CORNER_SCRATCH_O.set(c.co);
  for (let slot = 0; slot < 8; slot++) {
    const from = move.cp[slot];
    c.cp[slot] = CORNER_SCRATCH_P[from];
    c.co[slot] = (CORNER_SCRATCH_O[from] + move.co[slot]) % 3;
  }
}

export function multiplyEdgesInPlace(c: CubieState, move: { ep: readonly number[]; eo: readonly number[] }): void {
  EDGE_SCRATCH_P.set(c.ep);
  EDGE_SCRATCH_O.set(c.eo);
  for (let slot = 0; slot < 12; slot++) {
    const from = move.ep[slot];
    c.ep[slot] = EDGE_SCRATCH_P[from];
    c.eo[slot] = (EDGE_SCRATCH_O[from] + move.eo[slot]) & 1;
  }
}

export function applyMoveInPlace(c: CubieState, moveNumber: number): void {
  const quarter = BASIC[(moveNumber / 3) | 0];
  const repetitions = (moveNumber % 3) + 1;
  for (let r = 0; r < repetitions; r++) {
    multiplyCornersInPlace(c, quarter);
    multiplyEdgesInPlace(c, quarter);
  }
}

export function applyMoves(c: CubieState, moves: ArrayLike<number>): CubieState {
  const out = cloneState(c);
  for (let i = 0; i < moves.length; i++) applyMoveInPlace(out, moves[i]);
  return out;
}

export function isSolved(c: CubieState): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function multiplyStates(a: CubieState, b: CubieState): CubieState {
  const out = solvedState();
  for (let slot = 0; slot < 8; slot++) {
    const from = b.cp[slot];
    out.cp[slot] = a.cp[from];
    out.co[slot] = (a.co[from] + b.co[slot]) % 3;
  }
  for (let slot = 0; slot < 12; slot++) {
    const from = b.ep[slot];
    out.ep[slot] = a.ep[from];
    out.eo[slot] = (a.eo[from] + b.eo[slot]) & 1;
  }
  return out;
}

export function inverseState(c: CubieState): CubieState {
  const out = solvedState();
  for (let slot = 0; slot < 8; slot++) {
    const cubie = c.cp[slot];
    out.cp[cubie] = slot;
    out.co[cubie] = (3 - c.co[slot]) % 3;
  }
  for (let slot = 0; slot < 12; slot++) {
    const cubie = c.ep[slot];
    out.ep[cubie] = slot;
    out.eo[cubie] = c.eo[slot];
  }
  return out;
}

export function stateToFacelets(c: CubieState): string {
  const out = new Array<string>(54);
  for (let face = 0; face < 6; face++) out[9 * face + 4] = FACES[face];
  for (let slot = 0; slot < 8; slot++) {
    const label = CORNER_LABELS[c.cp[slot]];
    for (let n = 0; n < 3; n++) out[CORNER_FACELETS[slot][(n + c.co[slot]) % 3]] = label[n];
  }
  for (let slot = 0; slot < 12; slot++) {
    const label = EDGE_LABELS[c.ep[slot]];
    for (let n = 0; n < 2; n++) out[EDGE_FACELETS[slot][(n + c.eo[slot]) & 1]] = label[n];
  }
  return out.join('');
}

export function faceletsToState(text: string): CubieState | null {
  if (!/^[URFDLB]{54}$/.test(text)) return null;
  for (let face = 0; face < 6; face++) if (text[9 * face + 4] !== FACES[face]) return null;

  const out = solvedState();
  const cornersSeen = new Uint8Array(8);
  for (let slot = 0; slot < 8; slot++) {
    let orientation = 0;
    while (orientation < 3) {
      const colour = text[CORNER_FACELETS[slot][orientation]];
      if (colour === 'U' || colour === 'D') break;
      orientation++;
    }
    if (orientation === 3) return null;
    const wanted = text[CORNER_FACELETS[slot][orientation]] + text[CORNER_FACELETS[slot][(orientation + 1) % 3]] + text[CORNER_FACELETS[slot][(orientation + 2) % 3]];
    const cubie = CORNER_LABELS.indexOf(wanted);
    if (cubie < 0 || cornersSeen[cubie] !== 0) return null;
    cornersSeen[cubie] = 1;
    out.cp[slot] = cubie;
    out.co[slot] = orientation;
  }

  const edgesSeen = new Uint8Array(12);
  for (let slot = 0; slot < 12; slot++) {
    const a = text[EDGE_FACELETS[slot][0]];
    const b = text[EDGE_FACELETS[slot][1]];
    let cubie = EDGE_LABELS.indexOf(a + b);
    let orientation = 0;
    if (cubie < 0) {
      cubie = EDGE_LABELS.indexOf(b + a);
      orientation = 1;
    }
    if (cubie < 0 || edgesSeen[cubie] !== 0) return null;
    edgesSeen[cubie] = 1;
    out.ep[slot] = cubie;
    out.eo[slot] = orientation;
  }

  return stateToFacelets(out) === text ? out : null;
}

export function moveName(moveNumber: number): string {
  return FACES[(moveNumber / 3) | 0] + ['', '2', "'"][moveNumber % 3];
}

export function invertMove(moveNumber: number): number {
  const face = (moveNumber / 3) | 0;
  const power = moveNumber % 3;
  return face * 3 + (power === 1 ? 1 : 2 - power);
}

export function invertMoves(moves: ArrayLike<number>): number[] {
  const out = new Array<number>(moves.length);
  for (let i = 0; i < moves.length; i++) out[i] = invertMove(moves[moves.length - 1 - i]);
  return out;
}

export function parseMoves(text: string): number[] | null {
  const moves: number[] = [];
  for (const token of text.split(/\s+/)) {
    if (token.length === 0) continue;
    const match = /^([URFDLB])([2']?)$/.exec(token);
    if (match === null) return null;
    moves.push(FACES.indexOf(match[1]) * 3 + (match[2] === '' ? 0 : match[2] === '2' ? 1 : 2));
  }
  return moves;
}

export function formatMoves(moves: ArrayLike<number>): string {
  return Array.from(moves, moveName).join(' ');
}

export function simplifyMoves(moves: ArrayLike<number>): number[] {
  const stack: number[] = [];
  for (const move of moves) {
    const face = (move / 3) | 0;
    const power = (move % 3) + 1;
    if (stack.length !== 0 && ((stack[stack.length - 1] / 3) | 0) === face) {
      const combined = (power + (stack.pop()! % 3) + 1) % 4;
      if (combined !== 0) stack.push(face * 3 + combined - 1);
    } else {
      stack.push(move);
    }
  }
  return stack;
}
