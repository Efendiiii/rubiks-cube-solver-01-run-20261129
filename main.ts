// Rubik's Cube solver — entry for make.fun rubiks-cube-solver-01-run-20261129.
//
// v1 (safety net): the house baseline's own two-phase solver (cubejs 1.3.2,
// MIT — see NOTICE), first solution of at most 22 moves. Guarantees every
// instance is answered in the stated format (passed = 1) while the stronger
// solver in src/ is built and verified. Deterministic: node budgets only,
// never the wall clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './src/fallback-cube.mjs';
import { initTables, solve } from './src/fallback-twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solve(cube, { maxLength: 22, first: true });
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
