import { describe, it, expect } from "vitest";
import { generatePuzzle, hasUniqueSolution, Difficulty } from "@/lib/sudoku";

const PUZZLES_PER_LEVEL = 25;

const emptyGrid = (): (number | null)[][] => Array.from({ length: 9 }, () => Array(9).fill(null));

const solvedGrid = (): (number | null)[][] =>
  emptyGrid().map((row, r) => row.map((_, c) => ((r * 3 + Math.floor(r / 3) + c) % 9) + 1));

describe("hasUniqueSolution", () => {
  it("accepts a solved grid", () => {
    expect(hasUniqueSolution(solvedGrid())).toBe(true);
  });

  it("rejects an empty grid", () => {
    expect(hasUniqueSolution(emptyGrid())).toBe(false);
  });

  it("rejects conflicting givens", () => {
    const grid = emptyGrid();
    grid[0][0] = 5;
    grid[0][8] = 5;
    expect(hasUniqueSolution(grid)).toBe(false);
  });

  it("rejects a grid with two interchangeable digits", () => {
    // With every 1 and 2 removed, swapping the two digits gives a second solution.
    const grid = solvedGrid().map((row) => row.map((v) => (v === 1 || v === 2 ? null : v)));
    expect(hasUniqueSolution(grid)).toBe(false);
  });
});

describe("generatePuzzle", () => {
  it.each<Difficulty>(["easy", "medium", "hard"])(
    "generates %s puzzles with exactly one solution",
    (difficulty) => {
      for (let i = 0; i < PUZZLES_PER_LEVEL; i++) {
        const { board, solution } = generatePuzzle(difficulty);

        expect(hasUniqueSolution(board.map((row) => row.map((cell) => cell.value)))).toBe(true);
        expect(hasUniqueSolution(solution)).toBe(true);
        board.forEach((row, r) =>
          row.forEach((cell, c) => {
            expect(cell.given).toBe(cell.value !== null);
            if (cell.given) expect(cell.value).toBe(solution[r][c]);
          }),
        );
      }
    },
    20_000,
  );
});
