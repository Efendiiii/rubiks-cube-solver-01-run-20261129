// Cross-verification: my src/cube.ts against the kit's cube.mjs (the
// generator/checker reference). Run: node test/run-tests.mjs
import { Cube as KitCube, moveName as kitMoveName } from '/home/hatch/workspace/makefun/rubiks/rubiks-cube-solver-01-run-20261129-kit/baselines/two-phase/cube.mjs';
import * as mine from '/home/hatch/workspace/makefun/rubiks/repo/src/cube.ts';

let fails = 0;
const check = (cond, label) => {
  if (!cond) {
    fails++;
    console.log('FAIL', label);
  }
};

// Deterministic PRNG (mulberry32).
const rng = (() => {
  let s = 0x9e3779b9;
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
const randInt = (n) => Math.floor(rng() * n);

// 1. Move names agree.
for (let m = 0; m < 18; m++) check(mine.moveName(m) === kitMoveName(m), `moveName ${m}`);

// 2. Random scrambles: facelets agree, parse round-trips, validity agrees.
for (let trial = 0; trial < 2000; trial++) {
  const len = 1 + randInt(40);
  const moves = [];
  let lastFace = -1;
  for (let i = 0; i < len; i++) {
    let f;
    do { f = randInt(6); } while (f === lastFace);
    lastFace = f;
    moves.push(f * 3 + randInt(3));
  }
  const kit = new KitCube();
  const my = mine.solvedCubie();
  for (const m of moves) {
    kit.turn(m);
    mine.turn(my, m);
  }
  const kf = kit.toFacelets();
  const mf = mine.toFacelets(my);
  check(kf === mf, `facelets trial ${trial} moves=${moves.map(mine.moveName).join(' ')}`);
  const parsed = mine.fromFacelets(kf);
  check(parsed !== null && mine.toFacelets(parsed) === kf, `parse trial ${trial}`);
  check(mine.isValidCube(my), `valid trial ${trial}`);
  // Inverse returns to solved.
  const inv = mine.inverseMoves(moves);
  mine.applyMoves(my, inv);
  check(mine.isSolved(my), `inverse trial ${trial}`);
  // Kit parse agrees with mine on the same string.
  const kitParsed = KitCube.fromFacelets(mf);
  check(kitParsed !== null && kitParsed.toFacelets() === mf, `kit parse trial ${trial}`);
}

// 3. Single-move identities: U4 = identity, U U' = identity, etc.
for (let f = 0; f < 6; f++) {
  const c = mine.solvedCubie();
  for (let k = 0; k < 4; k++) mine.turn(c, f * 3);
  check(mine.isSolved(c), `face ${f} x4 identity`);
  const c2 = mine.solvedCubie();
  mine.turn(c2, f * 3);
  mine.turn(c2, f * 3 + 2);
  check(mine.isSolved(c2), `face ${f} quarter+counter identity`);
  const c3 = mine.solvedCubie();
  mine.turn(c3, f * 3 + 1);
  mine.turn(c3, f * 3 + 1);
  check(mine.isSolved(c3), `face ${f} half x2 identity`);
}

// 4. Known facelet strings: solved, U, R, U R.
check(mine.toFacelets(mine.solvedCubie()) === 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB', 'solved facelets');
const u = mine.solvedCubie(); mine.turn(u, 0);
check(mine.toFacelets(u) === new KitCube().turn(0).toFacelets(), 'U facelets vs kit');

// 5. Invalid strings rejected.
check(mine.fromFacelets('U'.repeat(54)) === null, 'uniform string invalid');
check(mine.fromFacelets('UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBB') === null, 'short string invalid');
check(mine.fromFacelets('X'.repeat(54)) === null, 'bad letters invalid');

console.log(fails === 0 ? 'ALL CUBE TESTS PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
