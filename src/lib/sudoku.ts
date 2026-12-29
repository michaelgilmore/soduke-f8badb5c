export type Difficulty = 'easy' | 'medium' | 'hard';

export type CellValue = number | null;

export interface Cell {
  value: CellValue;
  given: boolean;
  notes: Set<number>;
}

export type Board = Cell[][];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isValid(grid: (number | null)[][], row: number, col: number, num: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (grid[row][i] === num || grid[i][col] === num) return false;
  }
  const br = Math.floor(row / 3) * 3;
  const bc = Math.floor(col / 3) * 3;
  for (let r = br; r < br + 3; r++) {
    for (let c = bc; c < bc + 3; c++) {
      if (grid[r][c] === num) return false;
    }
  }
  return true;
}

function solve(grid: (number | null)[][]): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === null) {
        const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        for (const n of nums) {
          if (isValid(grid, r, c, n)) {
            grid[r][c] = n;
            if (solve(grid)) return true;
            grid[r][c] = null;
          }
        }
        return false;
      }
    }
  }
  return true;
}

/** True if the puzzle has exactly one solution. */
export function hasUniqueSolution(puzzle: (number | null)[][]): boolean {
  // Bit n of a mask is set when digit n is already used in that row/column/box.
  const rows = Array(9).fill(0);
  const cols = Array(9).fill(0);
  const boxes = Array(9).fill(0);
  const empty: [r: number, c: number, b: number][] = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const v = puzzle[r][c];
      if (v === null) {
        empty.push([r, c, b]);
        continue;
      }
      const bit = 1 << v;
      if ((rows[r] | cols[c] | boxes[b]) & bit) return false; // conflicting givens
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
    }
  }

  let found = 0;
  const search = (depth: number) => {
    if (depth === empty.length) {
      found++;
      return;
    }
    // Branch on the empty cell with the fewest candidates to keep the search small.
    let bestIndex = depth;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = depth; i < empty.length && bestCount > 1; i++) {
      const [r, c, b] = empty[i];
      const mask = 0b1111111110 & ~(rows[r] | cols[c] | boxes[b]);
      let count = 0;
      for (let m = mask; m; m &= m - 1) count++;
      if (count < bestCount) {
        bestIndex = i;
        bestMask = mask;
        bestCount = count;
      }
    }
    if (bestCount === 0) return;

    [empty[depth], empty[bestIndex]] = [empty[bestIndex], empty[depth]];
    const [r, c, b] = empty[depth];
    for (let n = 1; n <= 9 && found < 2; n++) {
      const bit = 1 << n;
      if (!(bestMask & bit)) continue;
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
      search(depth + 1);
      rows[r] ^= bit;
      cols[c] ^= bit;
      boxes[b] ^= bit;
    }
    [empty[depth], empty[bestIndex]] = [empty[bestIndex], empty[depth]];
  };
  search(0);
  return found === 1;
}

const CLUES: Record<Difficulty, number> = { easy: 42, medium: 32, hard: 24 };
const MAX_ATTEMPTS = 20;

export function generatePuzzle(difficulty: Difficulty): { board: Board; solution: number[][] } {
  const target = CLUES[difficulty];
  let grid: (number | null)[][] = [];
  let solution: number[][] = [];
  let fewestClues = Infinity;

  // Not every solved grid can be dug down to the target, so retry with a new one
  // and keep the best. Every candidate has exactly one solution.
  for (let attempt = 0; attempt < MAX_ATTEMPTS && fewestClues > target; attempt++) {
    const candidate: (number | null)[][] = Array.from({ length: 9 }, () => Array(9).fill(null));
    solve(candidate);
    const solved = candidate.map(row => row.map(v => v!));

    let clues = 81;
    for (const pos of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
      if (clues <= target) break;
      const r = Math.floor(pos / 9);
      const c = pos % 9;
      candidate[r][c] = null;
      if (hasUniqueSolution(candidate)) clues--;
      else candidate[r][c] = solved[r][c];
    }

    if (clues < fewestClues) {
      fewestClues = clues;
      grid = candidate;
      solution = solved;
    }
  }

  const board: Board = grid.map((row, r) =>
    row.map((val, c) => ({
      value: val,
      given: val !== null,
      notes: new Set<number>(),
    }))
  );
  
  return { board, solution };
}

export function checkErrors(board: Board, solution: number[][]): boolean[][] {
  return board.map((row, r) =>
    row.map((cell, c) => {
      if (cell.value === null || cell.given) return false;
      return cell.value !== solution[r][c];
    })
  );
}

export function isBoardComplete(board: Board, solution: number[][]): boolean {
  return board.every((row, r) =>
    row.every((cell, c) => cell.value === solution[r][c])
  );
}
