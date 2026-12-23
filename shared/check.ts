// Finds the first wrong line in a student's work. A line is right when it has the same solution as the problem.
import { MathError, eqL, isZero, q, sub, isAnswer, parseLine, sameSolution, solve, type Line } from "./algebra";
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
  // Once only numbers are left, 0 = 2 to 0 = 1 is fair: dividing by 2 leaves the 0 alone.
  if (isZero(prev.L.a) && isZero(prev.R.a)) return false;
  return eqL(prev.L, line.L) !== eqL(prev.R, line.R);
}

/** x = 0.46 for 13/28 is right to two places, but not exact. Ask for the fraction instead of marking it wrong. */
function rounded(problem: string, raw: string): string | null {
  const places = /(?:^|=)\s*-?\d*\.(\d+)\s*(?:=|$)/.exec(raw)?.[1].length;
  const line = parseLine(raw);
  const got = solve(line);
  const want = solve(parseLine(problem));
  if (!places || !isAnswer(line) || got.kind !== "one" || want.kind !== "one") return null;
  const off = sub(got.value, want.value);
  const unit = 10n ** BigInt(places);
  const size = off.n < 0n ? -off.n : off.n;
  const roundedOff = size * unit * 2n <= off.d;
  const cutOff = size * unit < off.d && off.n < 0n === want.value.n > 0n;
  return size > 0n && (roundedOff || cutOff) ? "That looks rounded. Write the exact value as a fraction." : null;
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
  const near = rounded(problem, raw);
  if (near) return near;
  return squash(raw) === squash(before.at(-1) ?? problem) ? "That is the same as the line above. Write what comes next." : null;
}
