import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { faceletsToState, formatMoves } from './src/cube.ts';
import { initialiseSolver, solveTwoPhase } from './src/search.ts';
import { solveMultiPhase } from './src/premoveSearch.ts';

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fixed work quotas, never clock quotas: every execution performs the same deterministic
// search and therefore writes byte-identical answers. The fallback is almost never needed;
// it exists so an unusually hard cube still receives a legal answer instead of silence.
const LAYERED_PROBES = 1_500;
const DEEP_PROBES = 4_500;
const LAYERED_NODES = 4_000_000;
const DEEP_NODES = 6_000_000;
const FALLBACK_NODES = 2_000_000;

initialiseSolver();

for (const id of readdirSync(inputDir).sort()) {
  const text = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
  const cube = faceletsToState(text);
  if (cube === null) throw new Error(`${id}/cube.txt does not name a legal cube`);

  const deep = solveMultiPhase(cube, {
    maxLength: 22,
    probeBudget: DEEP_PROBES,
    nodeBudget: DEEP_NODES,
    maxPreMoves: 3,
    preOrder: 'deep',
  });
  const layered = solveMultiPhase(cube, {
    maxLength: (deep.moves === null ? 22 : deep.moves.length - 1),
    probeBudget: LAYERED_PROBES,
    nodeBudget: LAYERED_NODES,
    maxPreMoves: 3,
    preOrder: 'layered',
  });
  let moves = deep.moves;
  if (moves === null || (layered.moves !== null && layered.moves.length < moves.length)) moves = layered.moves;
  if (moves === null) moves = solveTwoPhase(cube, { maxLength: 22, nodeBudget: FALLBACK_NODES }).moves;

  mkdirSync(join(outputDir, id), { recursive: true });
  writeFileSync(join(outputDir, id, 'solution.txt'), (moves === null ? '' : formatMoves(moves)) + '\n', 'utf8');
}
