// A made-up class, so the teacher screen has something to show. Offsets are seconds from when the class starts;
// negative ones have already happened. "you" is the visitor, dropped in one wrong line into a problem.
import type { Event } from "./classroom";
import { WRITTEN } from "./questions";
import type { Kind } from "./diagnose";

type Step = [at: number, e: Record<string, unknown>];
const line = (at: number, index: number, text: string): Step => [at, { type: "line", index, text }];
const q = (at: number, index: number, kind: Kind, n: 0 | 1 = 0): Step => [at, { type: "question", index, text: WRITTEN[kind][n], source: "written" }];

const CLASS: [id: string, name: string, problem: string, steps: Step[]][] = [
  ["s1", "Maya", "ds5", [line(-70, 0, "-6x - 10 = 4x + 12 + 8"), q(-68, 0, "distribute-sign"), line(14, 0, "-6x + 10 = 4x + 12 + 8"), line(40, 1, "-6x + 10 = 4x + 20"), line(75, 2, "-10x = 10"), line(100, 3, "x = -1")]],
  ["s2", "Jordan", "ds6", [line(-95, 0, "3d + 16 = -10 - 6d"), q(-93, 0, "distribute-sign"), line(-60, 0, "3d + 16 = -10 - 6"), q(-58, 0, "distribute-sign", 1), line(-25, 0, "3d + 16 = 10 + 6d"), [-20, { type: "ask" }]]],
  ["s3", "Priya", "bs3", [line(-80, 0, "-4w - 4 = 3"), line(-45, 1, "-4w = 7"), line(9, 2, "w = -7/4")]],
  ["s4", "Leo", "bs1", [line(-50, 0, "3x - 5 = 2"), q(-48, 0, "move-sign"), line(24, 0, "5x - 5 = 2"), line(52, 1, "5x = 7"), line(80, 2, "x = 7/5")]],
  ["s5", "Sam", "ds7", [line(-30, 0, "2k - 12 - 3k = 3k + 4"), q(-28, 0, "distribute-sign"), line(33, 0, "2k - 12 + 3k = 3k + 4"), line(66, 1, "5k - 12 = 3k + 4")]],
  ["s6", "Noor", "fr2", [line(-40, 0, "x/2 = 5"), line(18, 1, "x = 5/2"), q(20, 1, "wrong-inverse"), line(58, 1, "x = 10")]],
  ["s7", "Eli", "ts3", [line(-65, 0, "5x = 35"), line(-35, 1, "x = 7")]],
];

export function sampleEvents(start: number): Event[] {
  const out: Event[] = [];
  const put = (student: string, name: string, problem: string, steps: Step[]) => {
    out.push({ at: start - 120_000, student, type: "join", name, problem, sample: student !== "you" });
    for (const [at, e] of steps) out.push({ at: start + at * 1000, student, ...e } as Event);
  };
  put("you", "You", "ds1", [line(-20, 0, "3x - 5 = 6"), q(-19, 0, "distribute-part")]);
  for (const [id, name, problem, steps] of CLASS) put(id, name, problem, steps);
  return out.sort((a, b) => a.at - b.at);
}
