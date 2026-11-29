// Cubie model for the 3x3x3 cube — written from scratch for this entry,
// following Herbert Kociemba's published cubie representation (the same
// representation the competition kit's generator and checker share).
//
// A cube state is four arrays: corner permutation (cp) + corner orientation
// (co, 0..2), edge permutation (ep) + edge orientation (eo, 0..1).
// Corner orientation counts how far the corner's U/D-coloured sticker sits
// from the U/D facelet of its position (0 = on the U/D face).
// Edge orientation is 0 when the edge's primary (U/D or F/B) sticker sits
// on its primary facelet.
//
// Facelet string order (Kociemba): faces U, R, F, D, L, B, nine facelets
// each, read row by row as the face is seen from outside, U up for the
// side faces. Solved cube: U*9 R*9 F*9 D*9 L*9 B*9.
//
// Move numbering: face index (U=0, R=1, F=2, D=3, L=4, B=5) times 3 plus
// power (0 = quarter turn clockwise, 1 = half turn, 2 = counter-quarter),
// 18 moves total. Clockwise is seen looking at the face from outside.

export const FACES = 'URFDLB';

// Corner positions, in the order used by the facelet tables below.
export const URF = 0, UFL = 1, ULB = 2, UBR = 3, DFR = 4, DLF = 5, DBL = 6, DRB = 7;
// Edge positions.
export const UR = 0, UF = 1, UL = 2, UB = 3, DR = 4, DF = 5, DL = 6, DB = 7, FR = 8, FL = 9, BL = 10, BR = 11;

const faceIdx = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;

// Facelets of each corner position, in the order [primary (U/D), second, third].
// The primary facelet is always on U or D, which fixes the twist convention.
export const CORNER_FACELET: number[][] = [
  [faceIdx('U', 9), faceIdx('R', 1), faceIdx('F', 3)],
  [faceIdx('U', 7), faceIdx('F', 1), faceIdx('L', 3)],
  [faceIdx('U', 1), faceIdx('L', 1), faceIdx('B', 3)],
  [faceIdx('U', 3), faceIdx('B', 1), faceIdx('R', 3)],
  [faceIdx('D', 3), faceIdx('F', 9), faceIdx('R', 7)],
  [faceIdx('D', 1), faceIdx('L', 9), faceIdx('F', 7)],
  [faceIdx('D', 7), faceIdx('B', 9), faceIdx('L', 7)],
  [faceIdx('D', 9), faceIdx('R', 9), faceIdx('B', 7)],
];
// Facelets of each edge position, [primary (U/D or F/B), secondary].
export const EDGE_FACELET: number[][] = [
  [faceIdx('U', 6), faceIdx('R', 2)],
  [faceIdx('U', 8), faceIdx('F', 2)],
  [faceIdx('U', 4), faceIdx('L', 2)],
  [faceIdx('U', 2), faceIdx('B', 2)],
  [faceIdx('D', 6), faceIdx('R', 8)],
  [faceIdx('D', 2), faceIdx('F', 8)],
  [faceIdx('D', 4), faceIdx('L', 8)],
  [faceIdx('D', 8), faceIdx('B', 8)],
  [faceIdx('F', 6), faceIdx('R', 4)],
  [faceIdx('F', 4), faceIdx('L', 6)],
  [faceIdx('B', 6), faceIdx('L', 4)],
  [faceIdx('B', 4), faceIdx('R', 6)],
];
export const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
// Edge colours by home position: 8=FR, 9=FL, 10=BL, 11=BR.

export interface Cubie {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export function solvedCubie(): Cubie {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCubie(c: Cubie): Cubie {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

// The six quarter-turns as cubie permutations + orientation deltas.
// For a move m, newCubie[to] = oldCubie[from] with orientation added.
// (Kociemba's published move definitions; the same data the kit uses.)
export interface BasicMove { cp: number[]; co: number[]; ep: number[]; eo: number[]; }
export const BASIC: BasicMove[] = [
  { cp: [UBR, URF, UFL, ULB, DFR, DLF, DBL, DRB], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UB, UR, UF, UL, DR, DF, DL, DB, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [DFR, UFL, ULB, URF, DRB, DLF, DBL, UBR], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [FR, UF, UL, UB, BR, DF, DL, DB, DR, FL, BL, UR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [UFL, DLF, ULB, UBR, URF, DFR, DBL, DRB], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [UR, FL, UL, UB, DR, FR, DL, DB, UF, DF, BL, BR], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [URF, UFL, ULB, UBR, DLF, DBL, DRB, DFR], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [UR, UF, UL, UB, DF, DL, DB, DR, FR, FL, BL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, ULB, DBL, UBR, DFR, UFL, DLF, DRB], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [UR, UF, BL, UB, DR, DF, FL, DB, FR, UL, DL, BR], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [URF, UFL, UBR, DRB, DFR, DLF, ULB, DBL], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [UR, UF, UL, BR, DR, DF, DL, BL, FR, FL, UB, DB], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

/** Compose: target = target * m (apply m after target), corners only. */
export function cornerMultiply(t: Cubie, m: BasicMove): Cubie {
  const cp = new Array(8);
  const co = new Array(8);
  for (let to = 0; to < 8; to++) {
    const from = m.cp[to];
    cp[to] = t.cp[from];
    co[to] = (t.co[from] + m.co[to]) % 3;
  }
  t.cp = cp;
  t.co = co;
  return t;
}

/** Compose: target = target * m, edges only. */
export function edgeMultiply(t: Cubie, m: BasicMove): Cubie {
  const ep = new Array(12);
  const eo = new Array(12);
  for (let to = 0; to < 12; to++) {
    const from = m.ep[to];
    ep[to] = t.ep[from];
    eo[to] = (t.eo[from] + m.eo[to]) % 2;
  }
  t.ep = ep;
  t.eo = eo;
  return t;
}

/** Compose target with a whole move object (corners + edges). */
export function multiply(t: Cubie, m: Cubie): Cubie {
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let to = 0; to < 8; to++) {
    const from = m.cp[to];
    cp[to] = t.cp[from];
    co[to] = (t.co[from] + m.co[to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = m.ep[to];
    ep[to] = t.ep[from];
    eo[to] = (t.eo[from] + m.eo[to]) % 2;
  }
  t.cp = cp; t.co = co; t.ep = ep; t.eo = eo;
  return t;
}

/** Apply move number m (0..17) to the cube, in place. */
export function turn(c: Cubie, m: number): Cubie {
  const face = BASIC[(m / 3) | 0];
  const times = (m % 3) + 1;
  for (let k = 0; k < times; k++) {
    cornerMultiply(c, face);
    edgeMultiply(c, face);
  }
  return c;
}

/** Apply a list of move numbers, in place. */
export function applyMoves(c: Cubie, moves: number[]): Cubie {
  for (const m of moves) turn(c, m);
  return c;
}

/** The inverse of a move number: same face, power mirrored. */
export function inverseMove(m: number): number {
  const face = (m / 3) | 0;
  const power = m % 3;
  return face * 3 + (power === 1 ? 1 : 2 - power);
}

/** Inverse of a move list (reversed, each inverted). */
export function inverseMoves(moves: number[]): number[] {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) out[moves.length - 1 - i] = inverseMove(moves[i]);
  return out;
}

/** Inverse of a cube state: the cube that undoes it. */
export function inverseCubie(c: Cubie): Cubie {
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[c.cp[i]] = i;
    co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[c.ep[i]] = i;
    eo[c.ep[i]] = c.eo[i];
  }
  return { cp, co, ep, eo };
}

export function isSolved(c: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

/** Facelet string of the cube (54 letters, Kociemba order). */
export function toFacelets(c: Cubie): string {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 3; n++) {
      out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let n = 0; n < 2; n++) {
      out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
    }
  }
  return out.join('');
}

/** Parse a 54-letter facelet string into a cube, or null when invalid. */
export function fromFacelets(s: string): Cubie | null {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCubie();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (toFacelets(c) !== s) return null;
  return c;
}

/** Validate the cube laws (twist sum 0 mod 3, flip sum even, parity match). */
export function isValidCube(c: Cubie): boolean {
  let tw = 0;
  for (let i = 0; i < 8; i++) tw += c.co[i];
  if (tw % 3 !== 0) return false;
  let fl = 0;
  for (let i = 0; i < 12; i++) fl += c.eo[i];
  if (fl % 2 !== 0) return false;
  const parity = (perm: number[]): number => {
    let s = 0;
    for (let i = perm.length - 1; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (perm[j] > perm[i]) s++;
    return s % 2;
  };
  return parity(c.cp) === parity(c.ep);
}

/** Move number to name: U, U2, U', R, ... */
export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

/** Move name to number, or -1 when not a move. */
export function moveNumber(name: string): number {
  const m = /^([URFDLB])([2']?)$/.exec(name);
  if (m === null) return -1;
  return FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2);
}

/** Parse a space-separated move string into move numbers, or null. */
export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = moveNumber(tok);
    if (m < 0) return null;
    out.push(m);
  }
  return out;
}
