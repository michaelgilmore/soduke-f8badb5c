import { describe, it, expect } from "vitest";
import { findHint } from "@/lib/hints";
import { generatePuzzle, Difficulty } from "@/lib/sudoku";

const parse = (rows: string[]) => rows.map((row) => [...row].map((ch) => (ch === "." ? null : Number(ch))));

const solvedGrid = () =>
  Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => ((r * 3 + Math.floor(r / 3) + c) % 9) + 1),
  );

describe("findHint", () => {
  it("returns null for a full grid", () => {
    expect(findHint(solvedGrid(), solvedGrid())).toBeNull();
  });

  it("names a full house when a unit has one empty cell", () => {
    const grid: (number | null)[][] = solvedGrid();
    grid[4][4] = null;
    const hint = findHint(grid, solvedGrid());
    expect(hint).toMatchObject({ row: 4, col: 4, value: solvedGrid()[4][4] });
    expect(hint!.steps.map((s) => s.strategy)).toEqual(["Full House"]);
  });

  it("names a hidden single", () => {
    const grid = parse([
      ".8..5..96", "1....6...", "6..3.8...",
      "2496.5..3", ".5..3.46.", "3....792.",
      "...5.3..4", "...7....2", ".3.8.4.19",
    ]);
    const hint = findHint(grid, solvedGrid());
    expect(hint).toMatchObject({ row: 5, col: 8, value: 5 });
    expect(hint!.steps.map((s) => s.strategy)).toEqual(["Hidden Single"]);
  });

  it.each<Difficulty>(["easy", "medium", "hard"])(
    "solves %s puzzles without a wrong number or elimination",
    (difficulty) => {
      for (let i = 0; i < 10; i++) {
        const { board, solution } = generatePuzzle(difficulty);
        const values = board.map((row) => row.map((cell) => cell.value));
        for (let hint = findHint(values, solution); hint; hint = findHint(values, solution)) {
          expect(values[hint.row][hint.col]).toBeNull();
          expect(hint.value).toBe(solution[hint.row][hint.col]);
          for (const { row, col, digit } of hint.steps.flatMap((step) => step.removes)) {
            expect(digit).not.toBe(solution[row][col]);
          }
          values[hint.row][hint.col] = hint.value;
        }
        expect(values).toEqual(solution);
      }
    },
    30_000,
  );
});
