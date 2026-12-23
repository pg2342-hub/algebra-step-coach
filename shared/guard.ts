// Checks a question before a student sees it. If any rule fails, the question is not shown.
import { MathError, eq, parseLine, sameSolution, showQ, solve, type Q } from "./algebra";

const WORDS = 45;
const NUMBER = /\d+(?:\.\d+)?(?:\s*\/\s*\d+)?/g;

function toQ(s: string): Q | null {
  try {
    const l = parseLine(`0 = ${s}`);
    return l.kind === "equation" ? l.R.b : null;
  } catch { return null; }
}
const numbers = (s: string) => (s.match(NUMBER) ?? []).flatMap((n) => toQ(n) ?? []);

/** Returns the reasons to reject a question; an empty list means it can be shown. */
export function questionProblems(question: string, problem: string, lines: string[]): string[] {
  const out: string[] = [];
  const text = question.replace(/[\u2212\u2013]/g, "-").trim();
  if ((text.match(/\?/g) ?? []).length !== 1 || !text.endsWith("?")) out.push("must be exactly one question");
  if (text.split(/\s+/).length > WORDS) out.push(`longer than ${WORDS} words`);

  const shown = [problem, ...lines];
  const allowed = shown.flatMap(numbers);
  const fresh = numbers(text).filter((n) => !allowed.some((a) => eq(a, n)));
  if (fresh.length) out.push(`uses a number that is not in the student's work: ${fresh.map(showQ).join(", ")}`);

  // Any equation in the question must be one the student can already see.
  const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const seen = shown.map(squash);
  const target = solve(parseLine(problem));
  for (const m of text.matchAll(/[-\d(.][-\d\sa-z().+*/]*=[-\d\sa-z().+*/]*[\da-z)]|[a-z]\s*=\s*-?\s*[\d./]+/gi)) {
    // Words around an equation can match too, so keep only the longest piece that parses.
    const words = m[0].split(/\s+/);
    for (let len = words.length; len > 0; len--) {
      let hit = false;
      for (let i = 0; i + len <= words.length; i++) {
        const piece = words.slice(i, i + len).join(" ");
        try {
          const line = parseLine(piece);
          if (line.kind !== "equation") continue;
          hit = true;
          if (!seen.some((s) => s.includes(squash(piece))) && sameSolution(solve(line), target)) out.push(`gives away a correct line: ${piece}`);
          break;
        } catch (e) { if (!(e instanceof MathError)) throw e; }
      }
      if (hit) break;
    }
  }
  if (target.kind === "one") {
    const v = showQ(target.value).replace("/", "\\s*/\\s*");
    if (new RegExp(`(answer|solution|equals?|\\b[a-z]\\s+is|should be|get|becomes?)\\s+(is\\s+|to\\s+)?${v}(?![\\d/.])`, "i").test(text)) out.push("states the answer");
  } else if (/no solution|infinite|all numbers|every number|always true|never true/i.test(text)) out.push("states the answer");
  if (/\b(should (be|have been|become)|the correct (line|step|answer|sign) is|you need to|you should|instead of)\b/i.test(text)) out.push("tells the student what to do");
  return out;
}
