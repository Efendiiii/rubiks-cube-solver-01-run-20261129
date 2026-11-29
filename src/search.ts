// Two-phase IDA* search — written from scratch for this entry.
//
// Structure (Kociemba's two-phase algorithm, with the upgrades from the
// design doc):
//   * Phase 1: IDA* over all 18 moves with dist1 = max(sliceTwist,
//     sliceFlip, twistFlip) — the third table is this entry's upgrade over
//     the house baseline.
//   * Phase 2: IDA* over the ten subgroup moves with dist2 = max of the
//     two cubejs-style tables.
//   * Interleaving: the outer loop sweeps the phase-1 depth d1 ascending;
//     for each d1 the phase-1 tree is explored once and every phase-1 leaf
//     is tried in phase 2 with iterative deepening. The best total found
//     tightens the search, so later leaves only need to beat it. (An
//     earlier total-first sweep burned the whole budget re-running deep
//     phase-1 trees for totals whose phase-2 depth was too small to ever
//     succeed; d1-outer fixes that.)
//   * URF: the search runs in each of six whole-cube orientations and the
//     best solution across orientations wins; the winning moves are mapped
//     back through the orientation's move-conjugation map.
//   * Deterministic: node budgets only, never the wall clock. Every
//     solution is replayed by the caller before it is trusted.
//
// Move pruning (standard): no face twice in a row, and opposite faces only
// in the fixed order U-then-D, R-then-L, F-then-B, which removes duplicate
// sequences without removing any reachable state.

import {
  applyMoves,
  cloneCubie,
  fromFacelets,
  inverseMoves,
  isSolved,
  solvedCubie,
  toFacelets,
  turn,
  type Cubie,
} from './cube.ts';
import {
  cornerParity,
  flipOf,
  mpermOf,
  sliceOf,
  SOLVED_SLICE,
  twistOf,
  urfToDlfOf,
  urToDfOf,
} from './coord.ts';
import { orientCube, unorientMoves, URF_MOVE_MAPS } from './sym.ts';
import {
  buildTables,
  dist1,
  dist2,
  MOVES2,
  parityAfter,
  type Tables,
} from './tables.ts';

// Allowed next moves after a move of face `last` (6 = start of search).
const NEXT1: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2: Int8Array[] = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

export interface SearchOptions {
  /** Hard cap on total solution length (default 22). */
  maxLength?: number;
  /** Total node budget across all orientations (default 300000). */
  nodes?: number;
  /** Minimum phase-1 depth tried (default 0). */
  probeMin?: number;
  /** Maximum phase-1 depth tried (default maxLength). */
  probeMax?: number;
  /** Stop improving a cube once a solution this short is found (default 18). */
  targetLength?: number;
  /** Orientations to try, as indices 0..5 (default all six). */
  orientations?: number[];
}

export interface SearchResult {
  moves: number[];
  length: number;
  orientation: number;
  phase1Length: number;
  nodes: number;
}

export class Solver {
  readonly tables: Tables;
  nodesUsed = 0;
  nodeLimit: number;
  /** Stop improving once a solution this short is found (default 18). */
  stopLength = 18;
  private bestLength = Infinity;

  constructor(tables: Tables, nodeLimit: number) {
    this.tables = tables;
    this.nodeLimit = nodeLimit;
  }

  get overBudget(): boolean {
    return this.nodesUsed >= this.nodeLimit;
  }

  /**
   * Search one cube (in its own frame) for the shortest solution.
   * Outer loop over the phase-1 depth d1 (ascending); for each d1 the
   * phase-1 tree is explored ONCE and every phase-1 leaf is tried in phase
   * 2 with iterative deepening. The best total found tightens the search
   * (later leaves only need to beat it), so the first solution is not
   * necessarily the last: enumeration continues while budget remains.
   * Returns the best solution found, or null when the budget runs out
   * before any solution (or no solution fits maxLength).
   */
  searchCube(cube: Cubie, opts: SearchOptions): SearchResult | null {
    const maxLength = opts.maxLength ?? 22;
    const probeMin = opts.probeMin ?? 0;
    const probeMax = opts.probeMax ?? maxLength;
    this.stopLength = opts.targetLength ?? 17;
    this.bestLength = Infinity;
    const twist0 = twistOf(cube);
    const flip0 = flipOf(cube);
    const slice0 = sliceOf(cube);
    const d1min = dist1(this.tables, twist0, flip0, slice0);
    const path1 = new Int8Array(maxLength);
    const path2 = new Int8Array(maxLength);
    let best: number[] | null = null;
    let bestTotal = maxLength + 1;
    let bestD1 = 0;
    for (let d1 = Math.max(probeMin, d1min); d1 <= Math.min(probeMax, bestTotal - 1); d1++) {
      this.phase1Enumerate(cube, twist0, flip0, slice0, d1, bestTotal - 1 - d1, path1, path2, 0, 6, (moves, total) => {
        if (total < bestTotal) {
          best = moves;
          bestTotal = total;
          bestD1 = d1;
          this.bestLength = total;
        }
      });
      if (this.overBudget || this.bestLength <= this.stopLength) break;
    }
    if (best === null) return null;
    return { moves: best, length: bestTotal, orientation: -1, phase1Length: bestD1, nodes: this.nodesUsed };
  }

  /**
   * Phase-1 DFS to depth `togo`, enumerating every phase-1 leaf. At each
   * leaf the phase-2 coordinates are recomputed by replaying the phase-1
   * moves, and phase 2 is tried with iterative deepening up to maxD2.
   * Every leaf whose total beats the current best is reported via onBetter.
   */
  private phase1Enumerate(
    cube: Cubie,
    twist: number,
    flip: number,
    slice: number,
    togo: number,
    maxD2: number,
    path1: Int8Array,
    path2: Int8Array,
    depth: number,
    lastFace: number,
    onBetter: (moves: number[], total: number) => void,
  ): void {
    this.nodesUsed++;
    if (this.overBudget || this.bestLength <= this.stopLength) return;
    const h = dist1(this.tables, twist, flip, slice);
    if (h > togo) return;
    if (togo === 0) {
      if (h !== 0) return;
      const moves1 = Array.from(path1.slice(0, depth));
      const mid = cloneCubie(cube);
      applyMoves(mid, moves1);
      const solved2 = this.phase2Best(
        urToDfOf(mid), urfToDlfOf(mid), mpermOf(mid), cornerParity(mid),
        maxD2, path2,
      );
      if (solved2 !== null) onBetter([...moves1, ...solved2], depth + solved2.length);
      return;
    }
    const next = NEXT1[lastFace] as Int8Array;
    for (let i = 0; i < next.length; i++) {
      const m = next[i] as number;
      path1[depth] = m;
      const nt = this.tables.twistMove[twist * 18 + m] as number;
      const nf = this.tables.flipMove[flip * 18 + m] as number;
      const ns = ((this.tables.frToBrMove[(slice * 24) * 18 + m] as number) / 24) | 0;
      this.phase1Enumerate(cube, nt, nf, ns, togo - 1, maxD2, path1, path2, depth + 1, (m / 3) | 0, onBetter);
      if (this.overBudget) return;
    }
  }

  /**
   * Shortest phase-2 solution for a phase-1 leaf, by iterative deepening
   * from the dist2 lower bound up to maxD2. Returns null when none fits.
   */
  private phase2Best(
    urToDf: number,
    urfToDlf: number,
    mperm: number,
    parity: number,
    maxD2: number,
    path2: Int8Array,
  ): number[] | null {
    const d2min = dist2(this.tables, urToDf, urfToDlf, mperm, parity);
    for (let d2 = d2min; d2 <= maxD2; d2++) {
      const found = this.phase2(urToDf, urfToDlf, mperm, parity, d2, path2, 0, 6);
      if (found !== null) return found;
      if (this.overBudget) return null;
    }
    return null;
  }

  /** Phase-2 DFS to depth `togo` over the ten subgroup moves. */
  private phase2(
    urToDf: number,
    urfToDlf: number,
    mperm: number,
    parity: number,
    togo: number,
    path2: Int8Array,
    depth: number,
    lastFace: number,
  ): number[] | null {
    this.nodesUsed++;
    if (this.overBudget) return null;
    const h = dist2(this.tables, urToDf, urfToDlf, mperm, parity);
    if (h > togo) return null;
    if (togo === 0) return h === 0 ? [] : null;
    const next = NEXT2[lastFace] as Int8Array;
    for (let i = 0; i < next.length; i++) {
      const m = next[i] as number;
      path2[depth] = m;
      const nu = this.tables.urToDfMove[urToDf * 18 + m] as number;
      const nc = this.tables.urfToDlfMove[urfToDlf * 18 + m] as number;
      const nm = (this.tables.frToBrMove[(SOLVED_SLICE * 24 + mperm) * 18 + m] as number) % 24;
      const np = parityAfter(parity, m);
      const rest = this.phase2(nu, nc, nm, np, togo - 1, path2, depth + 1, (m / 3) | 0);
      if (rest !== null) return [m, ...rest];
      if (this.overBudget) return null;
    }
    return null;
  }
}

/**
 * Solve a cube in every requested orientation and return the shortest
 * solution found, mapped back to the original frame. The node budget is
 * split evenly across orientations (each gets its own Solver), so one
 * orientation cannot starve the others.
 */
export function solveBest(
  cube: Cubie,
  opts: SearchOptions & { tables: Tables },
): SearchResult | null {
  const orientations = opts.orientations ?? [0, 1, 2, 3, 4, 5];
  const perOrientation = Math.max(1000, Math.floor((opts.nodes ?? 300000) / orientations.length));
  let best: SearchResult | null = null;
  let totalNodes = 0;
  for (const o of orientations) {
    const solver = new Solver(opts.tables, perOrientation);
    const oriented = o === 0 ? cube : orientCube(cube, o);
    const found = solver.searchCube(oriented, opts);
    totalNodes += solver.nodesUsed;
    if (found !== null) {
      const moves = o === 0 ? found.moves : unorientMoves(found.moves, o);
      // The mapped-back moves must solve the original cube; verify here
      // so a mapping bug can never leak a bad solution.
      const check = cloneCubie(cube);
      applyMoves(check, moves);
      if (!isSolved(check)) continue;
      if (best === null || moves.length < best.length) {
        best = { moves, length: moves.length, orientation: o, phase1Length: found.phase1Length, nodes: totalNodes };
      }
      // A solution of length <= 16 is exceptional; stop early.
      if (best.length <= 16) break;
    }
  }
  if (best !== null) best.nodes = totalNodes;
  return best;
}

/** Build tables once and solve a facelet string; the entry-point helper. */
export function solveFacelets(facelets: string, opts: SearchOptions = {}): SearchResult | null {
  const cube = fromFacelets(facelets);
  if (cube === null) return null;
  const tables = buildTables();
  return solveBest(cube, { ...opts, tables });
}

export { fromFacelets, inverseMoves, solvedCubie, toFacelets, turn, URF_MOVE_MAPS };
