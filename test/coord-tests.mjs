// Verification for src/coord.ts + src/tables.ts + src/sym.ts.
// Run: node test/coord-tests.mjs
import * as cube from '/home/hatch/workspace/makefun/rubiks/repo/src/cube.ts';
import * as coord from '/home/hatch/workspace/makefun/rubiks/repo/src/coord.ts';
import * as tables from '/home/hatch/workspace/makefun/rubiks/repo/src/tables.ts';
import * as sym from '/home/hatch/workspace/makefun/rubiks/repo/src/sym.ts';

let fails = 0;
const check = (cond, label) => { if (!cond) { fails++; console.log('FAIL', label); } };

const rng = (() => {
  let s = 123456789;
  return () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
const randInt = (n) => Math.floor(rng() * n);
const randomMoves = (len) => {
  const out = [];
  let lastFace = -1;
  for (let i = 0; i < len; i++) {
    let f; do { f = randInt(6); } while (f === lastFace);
    lastFace = f;
    out.push(f * 3 + randInt(3));
  }
  return out;
};
const randomCube = (len = 25) => {
  const c = cube.solvedCubie();
  cube.applyMoves(c, randomMoves(len));
  return c;
};

// 1. set/get round-trips (exhaustive for small coords, sampled for large).
for (let v = 0; v < 2187; v++) {
  const c = coord.setTwist(cube.solvedCubie(), v);
  check(coord.twistOf(c) === v, `twist round-trip ${v}`);
}
for (let v = 0; v < 2048; v++) {
  const c = coord.setFlip(cube.solvedCubie(), v);
  check(coord.flipOf(c) === v, `flip round-trip ${v}`);
}
for (let v = 0; v < 495; v++) {
  const c = coord.setSlice(cube.solvedCubie(), v);
  check(coord.sliceOf(c) === v, `slice round-trip ${v}`);
}
for (let k = 0; k < 2000; k++) {
  const v = randInt(20160);
  check(coord.urfToDlfOf(coord.setUrfToDlf(cube.solvedCubie(), v)) === v, `urfToDlf round-trip ${v}`);
  check(coord.urToDfOf(coord.setUrToDf(cube.solvedCubie(), v)) === v, `urToDf round-trip ${v}`);
}
for (let k = 0; k < 2000; k++) {
  const v = randInt(11880);
  check(coord.frToBrOf(coord.setFrToBr(cube.solvedCubie(), v)) === v, `frToBr round-trip ${v}`);
}
check(coord.SOLVED_SLICE === coord.sliceOf(cube.solvedCubie()), 'solved slice value');
check(coord.frToBrOf(cube.solvedCubie()) % 24 === 0, 'solved frToBr mperm 0');
check(coord.mpermOf(cube.solvedCubie()) === 0, 'solved mperm 0');
check(coord.cornerParity(cube.solvedCubie()) === 0, 'solved parity 0');

// 2. Combination rank/unrank round-trip.
for (let k = 0; k < 300; k++) {
  const n = 4 + randInt(9);
  const kk = 1 + randInt(Math.min(n, 6));
  const set = [];
  while (set.length < kk) { const p = randInt(n); if (!set.includes(p)) set.push(p); }
  set.sort((a, b) => a - b);
  const r = coord.combinationRank(set);
  check(JSON.stringify(coord.combinationFromRank(r, kk, n)) === JSON.stringify(set), `comb rank ${set} n=${n}`);
}

// 3. URF rotations: order divides 4, inverses work, and conjugating a
// VALID cube by a rotation gives a valid cube. (A rotation itself is a
// reorientation, not a reachable cube state — its corner/edge parities
// legitimately differ — so isValidCube(rotation) must NOT be asserted.)
for (let o = 0; o < 6; o++) {
  const s = sym.URF_ROTATIONS[o];
  let p = cube.solvedCubie();
  for (let k = 0; k < 4; k++) cube.multiply(p, s);
  check(cube.isSolved(p), `rotation ${o} order divides 4`);
  const inv = sym.URF_ROTATION_INVERSES[o];
  const prod = cube.cloneCubie(s);
  cube.multiply(prod, inv);
  check(cube.isSolved(prod), `rotation ${o} inverse`);
  for (let k = 0; k < 20; k++) {
    check(cube.isValidCube(coord.conjugate(randomCube(12), s)), `conjugate valid o=${o}`);
  }
}
for (let trial = 0; trial < 200; trial++) {
  const x = randomCube(10);
  const o = randInt(6);
  const s = sym.URF_ROTATIONS[o];
  const mPrime = randInt(18);
  const m = sym.URF_MOVE_MAPS[o][mPrime];
  const left = cube.turn(coord.conjugate(cube.cloneCubie(x), s), mPrime);
  const right = coord.conjugate(cube.turn(cube.cloneCubie(x), m), s);
  check(cube.toFacelets(left) === cube.toFacelets(right), `conj identity trial ${trial} o=${o} m'=${mPrime}`);
  // Unorienting a solution of the conjugated cube solves the original.
  const xc = coord.conjugate(cube.cloneCubie(x), s);
  const solPrime = randomMoves(6);
  const solved = cube.cloneCubie(xc);
  cube.applyMoves(solved, solPrime);
  if (cube.isSolved(solved)) {
    const back = cube.cloneCubie(x);
    cube.applyMoves(back, sym.unorientMoves(solPrime, o));
    check(cube.isSolved(back), `unorient solves trial ${trial}`);
  }
}

// 4. Build tables (timed) and check move tables against the cubie model.
console.time('buildTables');
const T = tables.buildTables();
console.timeEnd('buildTables');
for (let trial = 0; trial < 500; trial++) {
  const c = randomCube(15);
  const m = randInt(18);
  const c2 = cube.cloneCubie(c);
  cube.turn(c2, m);
  check(T.twistMove[coord.twistOf(c) * 18 + m] === coord.twistOf(c2), `twistMove trial ${trial}`);
  check(T.flipMove[coord.flipOf(c) * 18 + m] === coord.flipOf(c2), `flipMove trial ${trial}`);
  check(T.frToBrMove[coord.frToBrOf(c) * 18 + m] === coord.frToBrOf(c2), `frToBrMove trial ${trial}`);
  check(T.urfToDlfMove[coord.urfToDlfOf(c) * 18 + m] === coord.urfToDlfOf(c2), `urfToDlfMove trial ${trial}`);
}
// URtoDF move table: only phase-2 moves, only from phase-2 states.
for (let trial = 0; trial < 300; trial++) {
  const c = randomCube(3);
  // Drive the cube into phase 2 with random phase-1-ish moves is complex;
  // instead build a phase-2 state directly: set coords.
  const p2 = cube.solvedCubie();
  coord.setUrToDf(p2, randInt(20160));
  coord.setUrfToDlf(p2, randInt(20160));
  coord.setFrToBr(p2, coord.SOLVED_SLICE * 24 + randInt(24));
  const m = tables.MOVES2[randInt(10)];
  const p2b = cube.cloneCubie(p2);
  cube.turn(p2b, m);
  check(coord.urToDfOf(p2b) >= 0, `urToDf stays in domain trial ${trial}`);
  check(T.urToDfMove[coord.urToDfOf(p2) * 18 + m] === coord.urToDfOf(p2b), `urToDfMove trial ${trial}`);
  check(T.urfToDlfMove[coord.urfToDlfOf(p2) * 18 + m] === coord.urfToDlfOf(p2b), `urfToDlfMove p2 trial ${trial}`);
  // Phase-2 moves keep the slice solved.
  check(coord.sliceOf(p2b) === coord.SOLVED_SLICE, `slice stays solved trial ${trial}`);
  check(tables.parityAfter(coord.cornerParity(p2), m) === coord.cornerParity(p2b), `parityMove trial ${trial}`);
}

// 5. Pruning tables: solved entry 0, no unreachable cells, max depths sane.
const maxOf = (a) => { let m = 0; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; };
const unreachable = (a) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] === 255) n++; return n; };
console.log('sliceTwist max', maxOf(T.sliceTwist), 'unreachable', unreachable(T.sliceTwist));
console.log('sliceFlip max', maxOf(T.sliceFlip), 'unreachable', unreachable(T.sliceFlip));
console.log('twistFlip max', maxOf(T.twistFlip), 'unreachable', unreachable(T.twistFlip));
console.log('sliceUrf max', maxOf(T.sliceUrfToDlfParity), 'unreachable', unreachable(T.sliceUrfToDlfParity));
console.log('sliceUr max', maxOf(T.sliceUrToDfParity), 'unreachable', unreachable(T.sliceUrToDfParity));
check(T.sliceTwist[coord.SOLVED_SLICE] === 0 && T.sliceFlip[coord.SOLVED_SLICE] === 0 && T.twistFlip[0] === 0, 'pruning solved 0');
check(unreachable(T.sliceTwist) === 0 && unreachable(T.sliceFlip) === 0, 'phase-1 tables fully reachable');
check(unreachable(T.twistFlip) === 0, 'twistFlip fully reachable');
check(unreachable(T.sliceUrfToDlfParity) === 0 && unreachable(T.sliceUrToDfParity) === 0, 'phase-2 tables fully reachable');

// 6. Admissibility: BFS true distances on all states within 5 moves of
// solved (raw 18-move space), dist1 must never exceed the true distance.
{
  const seen = new Map(); // facelet string -> true distance
  let frontier = [cube.solvedCubie()];
  seen.set(cube.toFacelets(frontier[0]), 0);
  for (let depth = 0; depth < 5; depth++) {
    const next = new Map();
    for (const c of frontier) {
      for (let m = 0; m < 18; m++) {
        const c2 = cube.cloneCubie(c);
        cube.turn(c2, m);
        const f = cube.toFacelets(c2);
        if (!seen.has(f)) { seen.set(f, depth + 1); next.set(f, c2); }
      }
    }
    frontier = [];
    for (const c of next.values()) frontier.push(c);
  }
  let checked = 0;
  for (const [f, d] of seen) {
    const c = cube.fromFacelets(f);
    const h = tables.dist1(T, coord.twistOf(c), coord.flipOf(c), coord.sliceOf(c));
    check(h <= d, `dist1 admissible ${f} h=${h} d=${d}`);
    checked++;
  }
  console.log(`admissibility dist1 checked on ${checked} states within 5 moves`);
}

// 7. Admissibility of dist2 on phase-2 states within 4 phase-2 moves.
{
  const seen = new Map();
  const start = cube.solvedCubie();
  seen.set(cube.toFacelets(start), 0);
  let frontier = [start];
  for (let depth = 0; depth < 4; depth++) {
    const next = [];
    for (const c of frontier) {
      for (const m of tables.MOVES2) {
        const c2 = cube.cloneCubie(c);
        cube.turn(c2, m);
        const f = cube.toFacelets(c2);
        if (!seen.has(f)) { seen.set(f, depth + 1); next.push(c2); }
      }
    }
    const uniq = new Map();
    for (const c of next) uniq.set(cube.toFacelets(c), c);
    frontier = [];
    for (const c of uniq.values()) frontier.push(c);
  }
  let checked = 0;
  for (const [f, d] of seen) {
    const c = cube.fromFacelets(f);
    const h = tables.dist2(T, coord.urToDfOf(c), coord.urfToDlfOf(c), coord.mpermOf(c), coord.cornerParity(c));
    check(h <= d, `dist2 admissible ${f} h=${h} d=${d}`);
    checked++;
  }
  console.log(`admissibility dist2 checked on ${checked} phase-2 states within 4 moves`);
}

console.log(fails === 0 ? 'ALL COORD/TABLES TESTS PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
