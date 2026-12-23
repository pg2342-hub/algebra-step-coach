// Finds the first wrong line in a student's work. A line is right when it has the same solution as the problem.
import { MathError, eqL, isAnswer, parseLine, sameSolution, solve, type Line } from "./algebra";
import { diagnose, type Diagnosis } from "./diagnose";

export type Checked = {
  /** Index into the student's lines (the problem itself is not one of them), or null when every line holds. */
  firstWrong: number | null;
  diagnosis: Diagnosis | null;
  solved: boolean;
};

export function checkWork(problem: string, lines: string[]): Checked {
  const start = parseLine(problem);
  const variable = start.kind === "equation" ? start.variable ?? undefined : undefined;
  const target = solve(start);
  let prev: Line = start;
  for (const [i, raw] of lines.entries()) {
    const line = parseLine(raw, variable);
    if (!sameSolution(solve(line), target) || (target.kind === "none" && oneSideChanged(prev, line))) {
      const diagnosis: Diagnosis = prev.kind === "equation" && line.kind === "equation" ? diagnose(prev, line) : { kind: "other", sure: "unknown" };
      return { firstWrong: i, diagnosis, solved: false };
    }
    prev = line;
  }
  return { firstWrong: null, diagnosis: null, solved: lines.length > 0 && isAnswer(prev) };
}

/**
 * With no solution, any two false equations have the same (empty) solution, so comparing solutions can't
 * catch a slip like 3x + 4 = 3(x + 2) to 3x + 4 = 3x + 2. Changing the value of just one side always is one.
 */
function oneSideChanged(prev: Line, line: Line): boolean {
  if (prev.kind !== "equation" || line.kind !== "equation") return false;
  return eqL(prev.L, line.L) !== eqL(prev.R, line.R);
}

const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** Why a line can't be taken yet, in words for the student, or null when it can be checked. */
export function lineProblem(problem: string, before: string[], raw: string): string | null {
  try {
    const start = parseLine(problem);
    parseLine(raw, start.kind === "equation" ? start.variable ?? undefined : undefined);
  } catch (e) {
    if (e instanceof MathError) return e.message;
    throw e;
  }
  return squash(raw) === squash(before.at(-1) ?? problem) ? "That is the same as the line above. Write what comes next." : null;
}
