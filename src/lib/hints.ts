import type { CellValue } from "./sudoku";

export type Position = [row: number, col: number];

export interface HintStep {
  /** Name of the strategy, e.g. "Hidden Single". */
  strategy: string;
  /** How the strategy works in general. Gives nothing away about the board. */
  description: string;
  /** How the strategy applies to this board. */
  detail: string;
  /** Cells that form the pattern. */
  cells: Position[];
  /** Candidates this step rules out. Empty for the last step, which places a number. */
  removes: { row: number; col: number; digit: number }[];
}

export interface Hint {
  row: number;
  col: number;
  value: number;
  /** Strategies in the order to apply them. The last one places the number. */
  steps: HintStep[];
}

const DESCRIPTIONS = {
  "Full House": "A row, column, or box has only one empty cell left. Fill in the missing number.",
  "Hidden Single": "A number has only one possible cell left in a row, column, or box.",
  "Naked Single": "A cell has only one possible number left, because its row, column, and box rule out the rest.",
  "Pointing Candidates":
    "All of a number's possible cells in a box lie in one row or column. Rule that number out of the rest of that row or column.",
  "Box/Line Reduction":
    "All of a number's possible cells in a row or column lie in one box. Rule that number out of the rest of that box.",
  "Naked Pair":
    "Two cells in a row, column, or box can hold only the same two numbers. Rule those numbers out of the other cells there.",
  "Hidden Pair":
    "Two numbers fit in only the same two cells of a row, column, or box. Rule every other number out of those cells.",
  "Naked Triple":
    "Three cells in a row, column, or box share only three possible numbers. Rule those numbers out of the other cells there.",
  "Hidden Triple":
    "Three numbers fit in only the same three cells of a row, column, or box. Rule every other number out of those cells.",
  "Naked Quad":
    "Four cells in a row, column, or box share only four possible numbers. Rule those numbers out of the other cells there.",
  "Hidden Quad":
    "Four numbers fit in only the same four cells of a row, column, or box. Rule every other number out of those cells.",
  "X-Wing":
    "In two rows, a number fits only in the same two columns. Rule it out of the rest of those columns. Rows and columns can be swapped.",
  Swordfish:
    "In three rows, a number fits only in the same three columns. Rule it out of the rest of those columns. Rows and columns can be swapped.",
  Jellyfish:
    "In four rows, a number fits only in the same four columns. Rule it out of the rest of those columns. Rows and columns can be swapped.",
  Skyscraper:
    "In two rows, a number has just two possible cells, and one from each row share a column. One of the other two must be that number, so rule it out of any cell that sees both. Rows and columns can be swapped.",
  "Two-String Kite":
    "A number has just two possible cells in a row and two in a column, and one from each share a box. One of the other two must be that number, so rule it out of any cell that sees both.",
  "Turbot Fish":
    "A number has just two possible cells in each of two areas, and one cell from each area see each other. One of the other two must be that number, so rule it out of any cell that sees both.",
  "XY-Wing":
    "A cell with two possible numbers sees two others that each share one of them, and those two share a third number. One of them must be that third number, so rule it out of any cell that sees both.",
  "XYZ-Wing":
    "A cell with three possible numbers sees two cells that each hold two of them. The number all three share must be in one of them, so rule it out of any cell that sees all three.",
  "XY-Chain":
    "Cells with two possible numbers link into a chain, each sharing a number with the next. One end must hold the number both ends share, so rule it out of any cell that sees both ends.",
  "Trial and Error":
    "No standard pattern helps here. Pick a cell with few options, try each one, and drop any that leads to a contradiction.",
} as const;

type Strategy = keyof typeof DESCRIPTIONS;

/** A deduction, plus the candidates that must already be ruled out for it to hold. */
interface Deduction {
  strategy: Strategy;
  cells: number[];
  needs: number[];
  detail: string;
}
interface Elimination extends Deduction {
  removes: number[];
}
interface Placement extends Deduction {
  cell: number;
  digit: number;
}
interface Unit {
  kind: "row" | "column" | "box";
  name: string;
  cells: number[];
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const ALL_CELLS = Array.from({ length: 81 }, (_, i) => i);
const BOX_NAMES = [
  "top-left", "top-middle", "top-right",
  "middle-left", "center", "middle-right",
  "bottom-left", "bottom-middle", "bottom-right",
];

const rowOf = (cell: number) => Math.floor(cell / 9);
const colOf = (cell: number) => cell % 9;
const boxOf = (cell: number) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3);

const ROWS: Unit[] = NINE.map((r) => ({
  kind: "row", name: `row ${r + 1}`, cells: ALL_CELLS.filter((x) => rowOf(x) === r),
}));
const COLS: Unit[] = NINE.map((c) => ({
  kind: "column", name: `column ${c + 1}`, cells: ALL_CELLS.filter((x) => colOf(x) === c),
}));
const BOXES: Unit[] = NINE.map((b) => ({
  kind: "box", name: `the ${BOX_NAMES[b]} box`, cells: ALL_CELLS.filter((x) => boxOf(x) === b),
}));
const UNITS = [...BOXES, ...ROWS, ...COLS];

const sees = (a: number, b: number) =>
  a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b));

// A candidate (this digit in this cell) is packed into one number.
const candidate = (cell: number, digit: number) => cell * 10 + digit;
const cellOf = (cand: number) => Math.floor(cand / 10);
const digitOf = (cand: number) => cand % 10;

const cellName = (cell: number) => `row ${rowOf(cell) + 1}, column ${colOf(cell) + 1}`;
const shortName = (cell: number) => `r${rowOf(cell) + 1}c${colOf(cell) + 1}`;
const list = (items: (string | number)[], word = "and") =>
  items.length < 3
    ? items.join(` ${word} `)
    : `${items.slice(0, -1).join(", ")}, ${word} ${items[items.length - 1]}`;
const cellList = (cells: number[]) => list(cells.map(shortName));

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => combinations(items.slice(i + 1), size - 1).map((rest) => [item, ...rest]));
}

/** The digits still possible in each cell. Filled cells have none. */
class Candidates {
  private cells: Set<number>[];

  constructor(values: CellValue[][]) {
    const flat = values.flat();
    this.cells = ALL_CELLS.map(
      (cell) =>
        new Set(flat[cell] !== null ? [] : DIGITS.filter((d) => !ALL_CELLS.some((o) => flat[o] === d && sees(cell, o)))),
    );
  }
  has(cell: number, digit: number) {
    return this.cells[cell].has(digit);
  }
  of(cell: number) {
    return [...this.cells[cell]];
  }
  remove(cand: number) {
    this.cells[cellOf(cand)].delete(digitOf(cand));
  }
  /** Cells in `cells` where `digit` still fits. */
  where(digit: number, cells: number[]) {
    return cells.filter((cell) => this.has(cell, digit));
  }
  /** The candidates for `digits` still present in `cells`. */
  present(cells: number[], digits: number[]) {
    return cells.flatMap((cell) => digits.filter((d) => this.has(cell, d)).map((d) => candidate(cell, d)));
  }
}

const except = <T,>(items: T[], excluded: T[]) => items.filter((item) => !excluded.includes(item));
const cross = (cells: number[], digits: number[]) => cells.flatMap((cell) => digits.map((d) => candidate(cell, d)));
/** What must be absent for `cells` to hold nothing but their current digits. */
const onlyTheseDigits = (cands: Candidates, cells: number[]) =>
  cells.flatMap((cell) => cross([cell], except(DIGITS, cands.of(cell))));

function findPlacements(cands: Candidates, values: CellValue[][]): Placement[] {
  const flat = values.flat();
  const found: Placement[] = [];

  for (const unit of UNITS) {
    const empty = unit.cells.filter((cell) => flat[cell] === null);
    if (empty.length !== 1) continue;
    const [cell] = empty;
    for (const digit of cands.of(cell)) {
      found.push({
        strategy: "Full House", cell, digit, cells: [cell], needs: [],
        detail: `${cellName(cell)} is the only empty cell in ${unit.name}, and ${digit} is the missing number.`,
      });
    }
  }
  for (const unit of UNITS) {
    for (const digit of DIGITS) {
      const spots = cands.where(digit, unit.cells);
      if (spots.length !== 1) continue;
      const [cell] = spots;
      found.push({
        strategy: "Hidden Single", cell, digit, cells: [cell],
        needs: cross(except(unit.cells, [cell]), [digit]),
        detail: `In ${unit.name}, ${digit} fits only in ${cellName(cell)}.`,
      });
    }
  }
  for (const cell of ALL_CELLS) {
    const digits = cands.of(cell);
    if (digits.length !== 1) continue;
    found.push({
      strategy: "Naked Single", cell, digit: digits[0], cells: [cell],
      needs: onlyTheseDigits(cands, [cell]),
      detail: `The only number that fits in ${cellName(cell)} is ${digits[0]}.`,
    });
  }
  return found;
}

function intersections(cands: Candidates): Elimination[] {
  const found: Elimination[] = [];
  for (const box of BOXES) {
    for (const line of [...ROWS, ...COLS]) {
      const shared = box.cells.filter((cell) => line.cells.includes(cell));
      if (shared.length === 0) continue;
      for (const digit of DIGITS) {
        for (const [from, to] of [[box, line], [line, box]]) {
          const cells = cands.where(digit, from.cells);
          if (cells.length < 2 || cells.some((cell) => !shared.includes(cell))) continue;
          found.push({
            strategy: from === box ? "Pointing Candidates" : "Box/Line Reduction",
            cells,
            needs: cross(except(from.cells, shared), [digit]),
            removes: cands.present(except(to.cells, shared), [digit]),
            detail: `In ${from.name}, ${digit} fits only in ${cellList(cells)}, which are all in ${to.name}.`,
          });
        }
      }
    }
  }
  return found;
}

const SIZE_NAMES = { 2: "Pair", 3: "Triple", 4: "Quad" } as const;

const nakedSubsets = (size: 2 | 3 | 4) => (cands: Candidates): Elimination[] =>
  UNITS.flatMap((unit) => {
    const open = unit.cells.filter((cell) => cands.of(cell).length > 0);
    const options = open.filter((cell) => cands.of(cell).length <= size);
    return combinations(options, size).flatMap((cells): Elimination[] => {
      const digits = DIGITS.filter((d) => cells.some((cell) => cands.has(cell, d)));
      if (digits.length !== size) return [];
      return [{
        strategy: `Naked ${SIZE_NAMES[size]}`,
        cells,
        needs: cross(cells, except(DIGITS, digits)),
        removes: cands.present(except(open, cells), digits),
        detail: `In ${unit.name}, ${cellList(cells)} can hold only ${list(digits)}.`,
      }];
    });
  });

const hiddenSubsets = (size: 2 | 3 | 4) => (cands: Candidates): Elimination[] =>
  UNITS.flatMap((unit) => {
    const options = DIGITS.filter((d) => {
      const count = cands.where(d, unit.cells).length;
      return count > 0 && count <= size;
    });
    return combinations(options, size).flatMap((digits): Elimination[] => {
      const cells = unit.cells.filter((cell) => digits.some((d) => cands.has(cell, d)));
      if (cells.length !== size) return [];
      return [{
        strategy: `Hidden ${SIZE_NAMES[size]}`,
        cells,
        needs: cross(except(unit.cells, cells), digits),
        removes: cands.present(cells, except(DIGITS, digits)),
        detail: `In ${unit.name}, ${list(digits)} fit only in ${cellList(cells)}.`,
      }];
    });
  });

const fish = (size: 2 | 3 | 4) => (cands: Candidates): Elimination[] =>
  [[ROWS, COLS], [COLS, ROWS]].flatMap(([lines, crossLines]) =>
    DIGITS.flatMap((digit) => {
      const options = lines.filter((line) => {
        const count = cands.where(digit, line.cells).length;
        return count >= 2 && count <= size;
      });
      return combinations(options, size).flatMap((chosen): Elimination[] => {
        const lineCells = chosen.flatMap((line) => line.cells);
        const cells = cands.where(digit, lineCells);
        const covers = crossLines.filter((line) => line.cells.some((cell) => cells.includes(cell)));
        if (covers.length !== size) return [];
        const coverCells = covers.flatMap((line) => line.cells);
        return [{
          strategy: ({ 2: "X-Wing", 3: "Swordfish", 4: "Jellyfish" } as const)[size],
          cells,
          needs: cross(except(lineCells, coverCells), [digit]),
          removes: cands.present(except(coverCells, lineCells), [digit]),
          detail: `In ${list(chosen.map((l) => l.name))}, ${digit} fits only in ${list(covers.map((l) => l.name))}.`,
        }];
      });
    }),
  );

/** Skyscraper, Two-String Kite, and Turbot Fish: two linked pairs of one digit. */
function linkedPairs(cands: Candidates): Elimination[] {
  const found: Elimination[] = [];
  for (const digit of DIGITS) {
    const pairs = UNITS.map((unit) => ({ unit, cells: cands.where(digit, unit.cells) })).filter(
      (pair) => pair.cells.length === 2,
    );
    for (const [one, two] of combinations(pairs, 2)) {
      if (one.cells.some((cell) => two.cells.includes(cell))) continue;
      for (const [endA, joinA] of [one.cells, [...one.cells].reverse()]) {
        for (const [endB, joinB] of [two.cells, [...two.cells].reverse()]) {
          if (!sees(joinA, joinB)) continue;
          const kinds = [one.unit.kind, two.unit.kind];
          const lines = !kinds.includes("box");
          let strategy: Strategy = "Turbot Fish";
          if (lines && kinds[0] === kinds[1] && (rowOf(joinA) === rowOf(joinB) || colOf(joinA) === colOf(joinB))) {
            strategy = "Skyscraper";
          } else if (lines && kinds[0] !== kinds[1] && boxOf(joinA) === boxOf(joinB)) {
            strategy = "Two-String Kite";
          }
          const cells = [endA, joinA, joinB, endB];
          found.push({
            strategy,
            cells,
            needs: [
              ...cross(except(one.unit.cells, one.cells), [digit]),
              ...cross(except(two.unit.cells, two.cells), [digit]),
            ],
            removes: cands.present(
              ALL_CELLS.filter((cell) => !cells.includes(cell) && sees(cell, endA) && sees(cell, endB)),
              [digit],
            ),
            detail:
              `${digit} fits only in ${cellList(one.cells)} in ${one.unit.name}, and only in ${cellList(two.cells)} in ${two.unit.name}. ` +
              `${shortName(joinA)} and ${shortName(joinB)} can't both be ${digit}, so ${shortName(endA)} or ${shortName(endB)} must be.`,
          });
        }
      }
    }
  }
  return found;
}

function xyzWings(cands: Candidates): Elimination[] {
  const pairs = ALL_CELLS.filter((cell) => cands.of(cell).length === 2);
  return ALL_CELLS.filter((cell) => cands.of(cell).length === 3).flatMap((pivot) => {
    const wings = pairs.filter((cell) => sees(cell, pivot) && cands.of(cell).every((d) => cands.has(pivot, d)));
    return combinations(wings, 2).flatMap(([a, b]): Elimination[] => {
      const shared = cands.of(a).filter((d) => cands.has(b, d));
      if (shared.length !== 1) return [];
      const cells = [a, pivot, b];
      return [{
        strategy: "XYZ-Wing",
        cells,
        needs: onlyTheseDigits(cands, cells),
        removes: cands.present(ALL_CELLS.filter((cell) => cells.every((other) => sees(cell, other))), shared),
        detail:
          `${shortName(pivot)} can be ${list(cands.of(pivot), "or")}, ${shortName(a)} can be ${list(cands.of(a), "or")}, ` +
          `and ${shortName(b)} can be ${list(cands.of(b), "or")}. One of the three must be ${shared[0]}.`,
      }];
    });
  });
}

/** Chains of two-candidate cells. An XY-Wing is a chain of exactly three. */
const xyChains = (minLength: number, maxLength: number) => (cands: Candidates): Elimination[] => {
  const found: Elimination[] = [];
  const pairs = ALL_CELLS.filter((cell) => cands.of(cell).length === 2);

  // `out` is the digit the last cell must hold if the first cell isn't `digit`.
  const extend = (chain: number[], digit: number, out: number) => {
    const last = chain[chain.length - 1];
    if (out === digit && chain.length >= minLength && chain[0] < last) {
      const removes = cands.present(
        ALL_CELLS.filter((cell) => !chain.includes(cell) && sees(cell, chain[0]) && sees(cell, last)),
        [digit],
      );
      if (removes.length > 0) {
        found.push({
          strategy: chain.length === 3 ? "XY-Wing" : "XY-Chain",
          cells: chain,
          needs: onlyTheseDigits(cands, chain),
          removes,
          detail:
            `Follow ${chain.map((cell) => `${shortName(cell)} (${cands.of(cell).join("/")})`).join(" → ")}. ` +
            `If ${shortName(chain[0])} isn't ${digit}, then ${shortName(last)} must be, so one of them is ${digit}.`,
        });
      }
    }
    if (chain.length === maxLength) return;
    for (const next of pairs) {
      if (chain.includes(next) || !sees(last, next) || !cands.has(next, out)) continue;
      extend([...chain, next], digit, cands.of(next).find((d) => d !== out)!);
    }
  };

  for (const start of pairs) {
    const [a, b] = cands.of(start);
    extend([start], a, b);
    extend([start], b, a);
  }
  return found.sort((x, y) => x.cells.length - y.cells.length);
};

/** Easiest first. Harder strategies are tried only when the easier ones run out. */
const TECHNIQUES: ((cands: Candidates) => Elimination[])[] = [
  intersections,
  nakedSubsets(2),
  hiddenSubsets(2),
  nakedSubsets(3),
  hiddenSubsets(3),
  fish(2),
  linkedPairs,
  xyChains(3, 3),
  xyzWings,
  fish(3),
  nakedSubsets(4),
  hiddenSubsets(4),
  fish(4),
  xyChains(4, 7),
];

const toPosition = (cell: number): Position => [rowOf(cell), colOf(cell)];
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Lists removed candidates by digit, e.g. "9 from r8c1 and r8c3". */
function describeRemovals(removes: number[]): string {
  const digits = DIGITS.filter((d) => removes.some((cand) => digitOf(cand) === d));
  return list(digits.map((d) => `${d} from ${cellList(removes.filter((cand) => digitOf(cand) === d).map(cellOf))}`));
}

/**
 * Finds the easiest next number and the strategies that lead to it.
 * `values` must hold no wrong numbers. Returns null if the grid is full.
 */
export function findHint(values: CellValue[][], solution: number[][]): Hint | null {
  const flat = values.flat();
  if (flat.every((value) => value !== null)) return null;

  const cands = new Candidates(values);
  // The step that ruled out each candidate the filled cells don't rule out themselves.
  const removedBy = new Map<number, Elimination>();

  const buildHint = (placement: Placement): Hint => {
    // Work backward from the placement, keeping only the eliminations it depends on.
    const used = new Map<Elimination, Set<number>>();
    const trace = (needs: number[]) => {
      for (const cand of needs) {
        const step = removedBy.get(cand);
        if (!step) continue;
        const relevant = used.get(step);
        if (relevant) {
          relevant.add(cand);
        } else {
          used.set(step, new Set([cand]));
          trace(step.needs);
        }
      }
    };
    trace(placement.needs);

    const order = [...new Set(removedBy.values())].filter((step) => used.has(step));
    const steps = order.map((step): HintStep => {
      const removes = [...used.get(step)!];
      return {
        strategy: step.strategy,
        description: DESCRIPTIONS[step.strategy],
        detail: `${capitalize(step.detail)} This rules out ${describeRemovals(removes)}.`,
        cells: step.cells.map(toPosition),
        removes: removes.map((cand) => ({
          row: rowOf(cellOf(cand)), col: colOf(cellOf(cand)), digit: digitOf(cand),
        })),
      };
    });
    steps.push({
      strategy: placement.strategy,
      description: DESCRIPTIONS[placement.strategy],
      detail: capitalize(placement.detail),
      cells: placement.cells.map(toPosition),
      removes: [],
    });
    return { row: rowOf(placement.cell), col: colOf(placement.cell), value: placement.digit, steps };
  };

  for (;;) {
    const hints = findPlacements(cands, values).map(buildHint);
    if (hints.length > 0) {
      return hints.reduce((best, hint) => (hint.steps.length < best.steps.length ? hint : best));
    }

    let progress = false;
    for (const technique of TECHNIQUES) {
      for (const step of technique(cands)) {
        for (const cand of step.removes) {
          if (removedBy.has(cand)) continue;
          removedBy.set(cand, step);
          cands.remove(cand);
          progress = true;
        }
      }
      if (progress) break;
    }
    if (progress) continue;

    const cell = ALL_CELLS.filter((c) => flat[c] === null).reduce((best, c) =>
      cands.of(c).length < cands.of(best).length ? c : best,
    );
    const digit = solution[rowOf(cell)][colOf(cell)];
    return buildHint({
      strategy: "Trial and Error", cell, digit, cells: [cell],
      needs: onlyTheseDigits(cands, [cell]),
      detail: `${cellName(cell)} can be ${list(cands.of(cell), "or")}. Only ${digit} works out.`,
    });
  }
}
