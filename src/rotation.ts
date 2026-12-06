import { FACES } from './cube.ts';

type Vec = [number, number, number];
type Rotation = {
  columns: [Vec, Vec, Vec];
  faceletMap: Uint8Array;
  moveFace: Uint8Array;
  rename: Uint8Array;
  name: string;
};

const faceNormals: Record<string, Vec> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

function geometry(face: string, cell: number): { position: Vec; normal: Vec } {
  const row = (cell / 3) | 0;
  const col = cell % 3;
  const c = col - 1;
  const r = row - 1;
  let position: Vec;
  switch (face) {
    case 'U': position = [c, 1, r]; break;
    case 'D': position = [c, -1, -r]; break;
    case 'F': position = [c, -r, 1]; break;
    case 'B': position = [-c, -r, -1]; break;
    case 'R': position = [1, -r, -c]; break;
    case 'L': position = [-1, -r, c]; break;
    default: throw new Error('bad face');
  }
  return { position, normal: faceNormals[face] };
}

const stickerGeometry = new Array<{ position: Vec; normal: Vec }>(54);
const stickerLookup = new Map<string, number>();
for (let faceIndex = 0; faceIndex < 6; faceIndex++) {
  const face = FACES[faceIndex];
  for (let cell = 0; cell < 9; cell++) {
    const index = faceIndex * 9 + cell;
    const g = geometry(face, cell);
    stickerGeometry[index] = g;
    stickerLookup.set(g.position.join(',') + '|' + g.normal.join(','), index);
  }
}

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const applyRotated = (columns: [Vec, Vec, Vec], v: Vec): Vec => [
  columns[0][0] * v[0] + columns[1][0] * v[1] + columns[2][0] * v[2],
  columns[0][1] * v[0] + columns[1][1] * v[1] + columns[2][1] * v[2],
  columns[0][2] * v[0] + columns[1][2] * v[1] + columns[2][2] * v[2],
];
const applyInverseRotated = (columns: [Vec, Vec, Vec], v: Vec): Vec => [
  dot(columns[0], v),
  dot(columns[1], v),
  dot(columns[2], v),
];

const basisChoices: Vec[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const normalToFace = new Map<string, number>();
for (let i = 0; i < 6; i++) normalToFace.set(faceNormals[FACES[i]].join(','), i);

function makeRotation(columns: [Vec, Vec, Vec], name: string): Rotation {
  const faceletMap = new Uint8Array(54);
  for (let source = 0; source < 54; source++) {
    const g = stickerGeometry[source];
    const p = applyRotated(columns, g.position);
    const n = applyRotated(columns, g.normal);
    const target = stickerLookup.get(p.join(',') + '|' + n.join(','));
    if (target === undefined) throw new Error('rotation leaves the facelet lattice');
    faceletMap[source] = target;
  }
  const moveFace = new Uint8Array(6);
  for (let face = 0; face < 6; face++) {
    const originalNormal = applyInverseRotated(columns, faceNormals[FACES[face]]);
    const originalFace = normalToFace.get(originalNormal.join(','));
    if (originalFace === undefined) throw new Error('rotation leaves the move lattice');
    moveFace[face] = originalFace;
  }
  const rename = new Uint8Array(6);
  for (let target = 0; target < 6; target++) rename[moveFace[target]] = target;
  return { columns, faceletMap, moveFace, rename, name };
}

export const ROTATIONS: Rotation[] = [];
for (const x of basisChoices) {
  for (const y of basisChoices) {
    if (dot(x, y) !== 0) continue;
    const z = cross(x, y);
    ROTATIONS.push(makeRotation([x, y, z], `${x.join('')}/${y.join('')}`));
  }
}

export const IDENTITY_ROTATION = ROTATIONS.findIndex((r) => r.columns[0][0] === 1 && r.columns[1][1] === 1 && r.columns[2][2] === 1);
export const ROTATION_R_TO_U = ROTATIONS.findIndex((r) => r.columns[0][1] === 1);
export const ROTATION_F_TO_U = ROTATIONS.findIndex((r) => r.columns[2][1] === 1);

export function rotateFacelets(text: string, rotationIndex: number): string {
  const rotation = ROTATIONS[rotationIndex];
  const out = new Array<string>(54);
  for (let source = 0; source < 54; source++) {
    const originalColour = FACES.indexOf(text[source]);
    out[rotation.faceletMap[source]] = FACES[rotation.rename[originalColour]];
  }
  return out.join('');
}

export function unrotateMove(move: number, rotationIndex: number): number {
  const rotation = ROTATIONS[rotationIndex];
  const rotatedFace = (move / 3) | 0;
  return rotation.moveFace[rotatedFace] * 3 + (move % 3);
}

export function unrotateMoves(moves: ArrayLike<number>, rotationIndex: number): number[] {
  return Array.from(moves, (move) => unrotateMove(move, rotationIndex));
}
