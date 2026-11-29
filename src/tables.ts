// Move tables and pruning (pattern-database) tables — written from scratch
// for this entry. Move tables are built by setting a coordinate on a fresh
// cube, applying each move, and reading the coordinate back, so they are
// correct exactly when the coordinate encode/decode in coord.ts is correct
// (the tests check that against the cubie model). Pruning tables are BFS
// distances in the projected coordinate spaces; a table entry is a lower
// bound on the true distance, so the search stays admissible.
//
// Tables:
//   twistMove, flipMove, frToBrMove, urfToDlfMove, urToDfMove (raw, 18 moves
//   except urToDf which is only valid for the ten phase-2 moves)
//   sliceTwist, sliceFlip (cubejs's phase-1 tables, same structure)
//   twistFlip (NEW: the joint twist+flip table — the main phase-1 upgrade)
//   sliceUrfToDlfParity, sliceUrToDfParity (cubejs's phase-2 tables)

import { BASIC, solvedCubie, type Cubie } from './cube.ts';
import {
  flipOf,
  frToBrOf,
  N_FLIP,
  N_FR_TO_BR,
  N_MPERM,
  N_SLICE,
  N_TWIST,
  N_URF_TO_DLF,
  N_UR_TO_DF,
  setFlip,
  setFrToBr,
  setTwist,
  setUrfToDlf,
  setUrToDf,
  SOLVED_SLICE,
  twistOf,
  urfToDlfOf,
  urToDfOf,
} from './coord.ts';

/** The ten phase-2 moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];

/** Corner parity after a move: quarter turns flip it, half turns do not. */
export function parityAfter(parity: number, m: number): number {
  return (m % 3) === 1 ? parity : parity ^ 1;
}

function buildMoveTable(
  size: number,
  set: (c: Cubie, v: number) => Cubie,
  get: (c: Cubie) => number,
  corners: boolean,
  moves: number[] = Array.from({ length: 18 }, (_, i) => i),
): Int32Array {
  const table = new Int32Array(size * 18).fill(-1);
  const cube = solvedCubie();
  const resetOther = (): void => {
    if (corners) {
      cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      cube.eo = new Array(12).fill(0);
    } else {
      cube.cp = [0, 1, 2, 3, 4, 5, 6, 7];
      cube.co = new Array(8).fill(0);
    }
  };
  const applyQuarter = (face: number): void => {
    const f = BASIC[face];
    if (corners) {
      const cp = new Array(8);
      const co = new Array(8);
      for (let to = 0; to < 8; to++) {
        const from = f.cp[to];
        cp[to] = cube.cp[from];
        co[to] = (cube.co[from] + f.co[to]) % 3;
      }
      cube.cp = cp;
      cube.co = co;
    } else {
      const ep = new Array(12);
      const eo = new Array(12);
      for (let to = 0; to < 12; to++) {
        const from = f.ep[to];
        ep[to] = cube.ep[from];
        eo[to] = (cube.eo[from] + f.eo[to]) % 2;
      }
      cube.ep = ep;
      cube.eo = eo;
    }
  };
  for (let i = 0; i < size; i++) {
    set(cube, i);
    resetOther();
    for (let face = 0; face < 6; face++) {
      // Quarter, half, counter-quarter, then one more quarter to restore.
      for (let k = 0; k < 3; k++) {
        applyQuarter(face);
        const m = face * 3 + k;
        if (moves.includes(m)) table[i * 18 + m] = get(cube);
      }
      applyQuarter(face);
    }
  }
  return table;
}

export interface Tables {
  twistMove: Int32Array;
  flipMove: Int32Array;
  frToBrMove: Int32Array;
  urfToDlfMove: Int32Array;
  urToDfMove: Int32Array;
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  twistFlip: Uint8Array;
  sliceUrfToDlfParity: Uint8Array;
  sliceUrToDfParity: Uint8Array;
}

/** Queue BFS over a projected state space from `root` (the projected state
 * of the solved cube); returns distances (255 = unreachable). */
function bfs(size: number, root: number, moves: number[], next: (i: number, m: number) => number): Uint8Array {
  const dist = new Uint8Array(size).fill(255);
  const queue = new Uint32Array(size);
  dist[root] = 0;
  let head = 0;
  let tail = 1;
  queue[0] = root;
  while (head < tail) {
    const i = queue[head++] as number;
    const d = (dist[i] as number) + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (j < 0 || j >= size) continue;
      if (dist[j] === 255) {
        dist[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return dist;
}

const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);

export function buildTables(): Tables {
  const twistMove = buildMoveTable(N_TWIST, setTwist, twistOf, true);
  const flipMove = buildMoveTable(N_FLIP, setFlip, flipOf, false);
  const frToBrMove = buildMoveTable(N_FR_TO_BR, setFrToBr, frToBrOf, false);
  const urfToDlfMove = buildMoveTable(N_URF_TO_DLF, setUrfToDlf, urfToDlfOf, true);
  const urToDfMove = buildMoveTable(N_UR_TO_DF, setUrToDf, urToDfOf, false, MOVES2);

  const sliceFromFrToBr = (slice: number, m: number): number =>
    ((frToBrMove[(slice * N_MPERM) * 18 + m] as number) / N_MPERM) | 0;

  // The solved slice has combination rank SOLVED_SLICE (494), not 0, in
  // this ranking — so the slice tables' BFS roots there, not at index 0.
  const sliceTwist = bfs(N_SLICE * N_TWIST, SOLVED_SLICE, ALL_MOVES, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return (twistMove[twist * 18 + m] as number) * N_SLICE + sliceFromFrToBr(slice, m);
  });
  const sliceFlip = bfs(N_SLICE * N_FLIP, SOLVED_SLICE, ALL_MOVES, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return (flipMove[flip * 18 + m] as number) * N_SLICE + sliceFromFrToBr(slice, m);
  });
  const twistFlip = bfs(N_TWIST * N_FLIP, 0, ALL_MOVES, (i, m) => {
    const flip = i % N_FLIP;
    const twist = (i / N_FLIP) | 0;
    return (twistMove[twist * 18 + m] as number) * N_FLIP + (flipMove[flip * 18 + m] as number);
  });

  // Phase-2 pruning: state (coord, mperm, parity); mperm moves via the
  // FRtoBR table at the solved slice (phase-2 moves keep the slice solved).
  const mpermAfter = (mperm: number, m: number): number =>
    (frToBrMove[(SOLVED_SLICE * N_MPERM + mperm) * 18 + m] as number) % N_MPERM;
  const sliceUrfToDlfParity = bfs(N_URF_TO_DLF * N_MPERM * 2, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const mperm = (((i / 2) | 0) % N_MPERM);
    const c = ((i / 2 / N_MPERM) | 0);
    return ((urfToDlfMove[c * 18 + m] as number) * N_MPERM + mpermAfter(mperm, m)) * 2 + parityAfter(parity, m);
  });
  const sliceUrToDfParity = bfs(N_UR_TO_DF * N_MPERM * 2, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const mperm = (((i / 2) | 0) % N_MPERM);
    const c = ((i / 2 / N_MPERM) | 0);
    return ((urToDfMove[c * 18 + m] as number) * N_MPERM + mpermAfter(mperm, m)) * 2 + parityAfter(parity, m);
  });

  return {
    twistMove, flipMove, frToBrMove, urfToDlfMove, urToDfMove,
    sliceTwist, sliceFlip, twistFlip, sliceUrfToDlfParity, sliceUrToDfParity,
  };
}

/** Phase-1 heuristic: max of the three tables (all admissible). */
export function dist1(t: Tables, twist: number, flip: number, slice: number): number {
  const a = t.sliceTwist[twist * N_SLICE + slice] as number;
  const b = t.sliceFlip[flip * N_SLICE + slice] as number;
  const c = t.twistFlip[twist * N_FLIP + flip] as number;
  return Math.max(a, b, c);
}

/** Phase-2 heuristic: max of the two tables (both admissible). */
export function dist2(t: Tables, urToDf: number, urfToDlf: number, mperm: number, parity: number): number {
  const a = t.sliceUrToDfParity[(urToDf * N_MPERM + mperm) * 2 + parity] as number;
  const b = t.sliceUrfToDlfParity[(urfToDlf * N_MPERM + mperm) * 2 + parity] as number;
  return Math.max(a, b);
}
