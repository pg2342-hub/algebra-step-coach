// Checks a question before a student sees it. If any rule fails, the question is not shown.
import { MathError, eq, parseLine, showQ, solve, type Q } from "./algebra";

const WORDS = 45;
const NAMES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const NUMBER = /\d+(?:\.\d+)?(?:\s*\/\s*\d+)?|\.\d+/g;

/** Rewrites spelled-out math as symbols, so "2x equals fifteen minus seven" reads as 2x = 15 - 7. */
function symbols(s: string): string {
  return s
    .replace(/[\u2212\u2013\u2014]/g, "-")
    // "one" is usually a plain word ("which one"), so it only counts right after a word like "is" or "equals".
    .replace(/\b(is|be|equals?|to|negative|minus|plus|times)\s+one\b(?!\s+(of|side|term|number))/gi, "$1 1")
    .replace(new RegExp(`\\b(${NAMES.filter((n) => n !== "one").join("|")})\\b`, "gi"), (w) => String(NAMES.indexOf(w.toLowerCase())))
    .replace(/\bnegative\s+(?=[\d.a-z(])/gi, (m, i: number, all: string) => (/^negative\s+(\d|[a-z]\b)/i.test(all.slice(i)) ? "-" : m))
    .replace(/\b(is\s+)?equals?(\s+to)?\b/gi, "=")
    .replace(/\bminus\b(?!\s+sign)/gi, "-")
    .replace(/\bplus\b(?!\s+sign)/gi, "+")
    .replace(/\btimes\b(?=\s*[-\d(])/gi, "*")
    .replace(/\bline\s+\d+\b/gi, "line")
    .replace(/[.,;:!?]+(?=\s|$)/g, " ; ");
}

const squash = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const toQ = (s: string): Q | null => {
  try {
    const l = parseLine(`0 = ${s}`);
    return l.kind === "equation" ? l.R.b : null;
  } catch (e) {
    if (e instanceof MathError) return null;
    throw e;
  }
};
const numbers = (s: string) => (s.match(NUMBER) ?? []).flatMap((n) => toQ(n) ?? []);

/** Returns the reasons to reject a question; an empty list means it can be shown. */
export function questionProblems(question: string, problem: string, lines: string[]): string[] {
  const out: string[] = [];
  const text = question.trim();
  if ((text.match(/\?/g) ?? []).length !== 1 || !text.endsWith("?")) out.push("must be exactly one question");
  if (text.split(/\s+/).length > WORDS) out.push(`is longer than ${WORDS} words`);

  const start = parseLine(problem);
  const v = start.kind === "equation" ? start.variable! : "x";
  const target = solve(start);
  const math = symbols(text);
  const work = [problem, ...lines];
  const allowed = work.flatMap(numbers);
  const seen = work.map(squash);

  const fresh = numbers(math).filter((n) => !allowed.some((a) => eq(a, n)));
  if (fresh.length) out.push(`uses a number that is not in the student's work (${fresh.map(showQ).join(", ")})`);

  // Runs of math. An equation or a sum has to be copied from the work, since a new one could be the corrected line.
  const run = new RegExp(`(?:[-+*/()=\\s]|\\d+(?:\\.\\d+)?|\\.\\d+|(?<![a-z'])${v}(?![a-z']))+`, "gi");
  for (const [raw] of math.matchAll(run)) {
    const piece = squash(raw).replace(/^[*/=)]+|[-+*/=(]+$/g, "");
    if (!/\d|[a-z]/i.test(piece) || !/[-+=]/.test(piece) || seen.some((s) => s.includes(piece))) continue;
    const product = /^(-?[\d./]+)\*\(?(-?[\d./]+)\)?$/.exec(piece);
    if (product && [product[1], product[2]].every((f) => seen.some((s) => s.includes(f)))) continue;
    out.push(`writes math that is not in the student's work (${raw.trim()})`);
  }

  if (target.kind === "one") {
    const answer = showQ(target.value).replace("/", "\\s*/\\s*");
    const filler = "(?:\\s+(?:is|be|was|really|just|actually|now|=|worth|must|should|could|would|come|out|to|the|answer|value|solution|number)|\\s*=)*";
    if (new RegExp(`(?:\\b(?:answer|solution)|(?<![a-z\\d'])${v})${filler}\\s+${answer}(?!\\s*[\\d/.*(]|\\s*${v}\\b)`, "i").test(math)) out.push("states the answer");
  } else {
    // Quoting the student's own wrong conclusion back to them gives nothing away.
    const claim = lines.length ? parseLine(lines[lines.length - 1]) : start;
    const rest = claim.kind !== "equation" && claim.kind !== target.kind ? text.toLowerCase().replaceAll(claim.text.toLowerCase(), "") : text;
    if (/no (solution|answer|value|number)|infinite|(all|any|every) (numbers?|values?)|(always|never) (true|equal|be equal|=|match)|nothing works/i.test(rest)) out.push("states the answer");
  }

  if (/\bshould (it |this |that |the \w+( \w+)? )?(be|say|have|become|equal)\b|\bthe (correct|right) (line|step|answer|sign) is\b|\byou (need to|should|have to|must)\b/i.test(text) ||
    /(^|[.!;:,]\s+)(please\s+)?(add|subtract|multiply|divide|move|change|replace|distribute|combine|flip)\b/i.test(text)) out.push("tells the student what to do");
  return out;
}
