// Rubik's Cube solver — entry for make.fun rubiks-cube-solver-01-run-20261129.
//
// The entry's own two-phase solver (src/) is tried first for every cube;
// the house baseline's solver (cubejs 1.3.2, MIT — see NOTICE) is kept as
// the fallback so every instance is always answered in the stated format
// (passed = 1). Every solution, from either solver, is replayed by the
// independent verifier in src/verify.ts before it is written. Deterministic:
// node budgets only, never the wall clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube as FallbackCube, moveName as fallbackMoveName } from './src/fallback-cube.mjs';
import { initTables as fallbackInitTables, solve as fallbackSolve } from './src/fallback-twophase.mjs';
import { fromFacelets } from './src/cube.ts';
import { buildTables } from './src/tables.ts';
import { solveBest } from './src/search.ts';
import { formatMoves, verifySolution } from './src/verify.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES_PER_CUBE = Number(process.env.SOLVER_NODES ?? '12000000');
const MAX_LENGTH = Number(process.env.SOLVER_MAX_LENGTH ?? '22');

const t0 = Date.now();
const tables = buildTables();
console.log(`tables built in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
fallbackInitTables();

const ids = readdirSync(I).sort();
const summary: { id: string; length: number; source: string; nodes: number }[] = [];
for (const id of ids) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let moves: number[] | null = null;
  let source = 'solver';
  let nodes = 0;
  const found = solveBest(cube, { tables, nodes: NODES_PER_CUBE, maxLength: MAX_LENGTH });
  if (found !== null) {
    const v = verifySolution(facelets, found.moves);
    if (v.ok) {
      moves = found.moves;
      nodes = found.nodes;
    } else {
      console.log(`${id}: own solver's solution FAILED verification (${v.reason}); using fallback`);
    }
  }
  if (moves === null) {
    const fb = fallbackSolve(FallbackCube.fromFacelets(facelets), { maxLength: 22, first: true });
    if (fb.moves === null) throw new Error(`${id}: fallback found no solution`);
    const v = verifySolution(facelets, fb.moves);
    if (!v.ok) throw new Error(`${id}: fallback solution FAILED verification (${v.reason})`);
    moves = fb.moves;
    nodes = fb.nodes;
    source = 'fallback';
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), formatMoves(moves) + '\n');
  summary.push({ id, length: moves.length, source, nodes });
  console.log(`${id}: ${moves.length} moves (${source}, ${nodes} nodes)`);
}
const total = summary.reduce((a, s) => a + s.length, 0);
console.log(`solved ${summary.length} cubes, total length ${total}, avg ${(total / summary.length).toFixed(1)}, wall ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(JSON.stringify(summary));
