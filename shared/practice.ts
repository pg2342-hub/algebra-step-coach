// Picks the next practice problem from what just happened. Plain rules, so a teacher can see why and overrule it.
import { KINDS, type Kind } from "./diagnose";
import { PROBLEMS, SKILL_LABEL, problem, type Problem, type Skill } from "./problems";

export type Finished = { problem: string; mistakes: Kind[] };
export type Pick = { problem: string; reason: string };

const byDistance = (level: number) => (a: Problem, b: Problem) => Math.abs(a.level - level) - Math.abs(b.level - level) || a.level - b.level;

export function pickNext(done: Finished[]): Pick | null {
  const last = done.at(-1);
  if (!last) return { problem: PROBLEMS[0].id, reason: "First problem" };
  const seen = new Set(done.map((d) => d.problem));
  const open = PROBLEMS.filter((p) => !seen.has(p.id));
  if (!open.length) return null;
  const { level, skill } = problem(last.problem);

  if (last.mistakes.length) {
    const counts = new Map<Kind, number>();
    for (const k of last.mistakes) counts.set(k, (counts.get(k) ?? 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const target: Skill = KINDS[top].skill ?? skill;
    const same = open.filter((p) => p.skill === target).sort(byDistance(level))[0];
    if (same) {
      const why = KINDS[top].skill ? KINDS[top].label.toLowerCase() : "needed another try";
      return { problem: same.id, reason: `More ${SKILL_LABEL[target].toLowerCase()}: ${why}` };
    }
  }
  const harder = open.filter((p) => p.level > level).sort(byDistance(level + 1))[0];
  if (harder && !last.mistakes.length) return { problem: harder.id, reason: "Solved with no mistakes, so one step harder" };
  return { problem: open.sort(byDistance(level))[0].id, reason: "Another at the same level" };
}
