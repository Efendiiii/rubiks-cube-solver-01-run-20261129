// Types for the vendored cubejs fallback (MIT, kit baseline).
export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor(cp?: number[], co?: number[], ep?: number[], eo?: number[]);
  multiply(m: Cube): Cube;
  applyMove(move: number): Cube;
  toFacelets(): string;
  verify(): number;
  clone(): Cube;
  static fromFacelets(s: string): Cube | null;
}
export const FACES: string;
export function moveName(m: number): string;
export function parseMoves(text: string): number[] | null;
