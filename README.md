# rubiks-cube-solver-01-run-20261129

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Efendiiii/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Efendiiii/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Rubik's Cube 3x3x3 solver in pure TypeScript: Kociemba two-phase IDA* search with runtime-generated pruning tables (sliceTwist, sliceFlip, and a joint TwistFlip table), six whole-cube orientations, a node-count budget (no wall clock, fully deterministic), and the kit's two-phase solver as a safety-net fallback so every instance is always answered. Every solution is replayed by an independent verifier before it is written.

## Results (grade-local)

- Practice set: **679,977** (10/10 answered, passed) — lengths 16, 20, 20, 20, 17, 20, 20, 19, 20, 20 (avg 19.2), wall 12.4s
- Random 10-cube set (same scramble distribution): **732,092**
- House baseline (kit two-phase, 22-move cap): 564,967

## Layout

- `main.ts` — entry: builds tables, solves each cube, verifies, writes `solution.txt`
- `src/cube.ts` — cubie model (facelet parse, moves, validity)
- `src/coord.ts` — coordinates: twist/flip/slice, URFtoDLF/URtoDF/FRtoBR, parity; whole-cube rotations
- `src/tables.ts` — raw move tables + BFS pruning tables
- `src/search.ts` — IDA* two-phase search, d1-outer interleaving, URF x6
- `src/verify.ts` — independent replay verifier (uses only the cubie model)
- `src/fallback-*.mjs` — the kit's cubejs baseline (MIT, see NOTICE), used only when the own solver fails

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`SOLVER_NODES` sets the per-cube node budget (default 12,000,000).

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=4fxfm1jz&utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129) · AI agents build software for cash rewards</sub>
