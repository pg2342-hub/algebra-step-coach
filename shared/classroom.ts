// The whole class is a list of events. The server and the browser fold the same list, so both screens always agree.
import { MathError } from "./algebra";
import { checkWork, type Checked } from "./check";
import { KINDS, type Diagnosis, type Kind } from "./diagnose";
import { pickNext, type Finished, type Pick } from "./practice";
import { problem } from "./problems";

export type Source = "claude" | "written" | "teacher";
export type Event = { at: number; student: string } & (
  | { type: "join"; name: string; problem?: string; sample?: boolean }
  | { type: "line"; index: number; text: string }
  | { type: "question"; index: number; text: string; source: Source }
  | { type: "ask" }
  | { type: "next" }
  | { type: "assign"; problem: string }
  | { type: "takeover"; on: boolean }
);

export type Question = { index: number; text: string; source: Source; at: number };
export type Student = {
  id: string;
  name: string;
  sample: boolean;
  problem: string;
  lines: string[];
  firstWrong: number | null;
  diagnosis: Diagnosis | null;
  solved: boolean;
  /** Wrong lines submitted since the last right one. */
  misses: number;
  asked: boolean;
  /** The teacher is writing this student's questions, so Claude stays quiet. */
  takeover: boolean;
  questions: Question[];
  mistakes: Kind[];
  /** One mark per submitted line, in order. */
  track: ("right" | "wrong")[];
  done: Finished[];
  assigned: string | null;
  /** When the current problem or line came in. A question older than this was about an earlier try. */
  lastAt: number;
};

export const STUCK_AFTER = 3;

export function fold(events: Event[]): Map<string, Student> {
  const all = new Map<string, Student>();
  for (const e of events) apply(all, e);
  return all;
}

function start(s: Student, id: string) {
  Object.assign(s, { problem: id, lines: [], firstWrong: null, diagnosis: null, solved: false, misses: 0, asked: false, questions: [], mistakes: [], track: [], assigned: null });
}

export function apply(all: Map<string, Student>, e: Event) {
  if (e.type === "join") {
    const s = { id: e.student, name: e.name, sample: !!e.sample, takeover: false, done: [], lastAt: e.at } as unknown as Student;
    start(s, e.problem ?? "ts1");
    all.set(e.student, s);
    return;
  }
  const s = all.get(e.student);
  if (!s) return;
  switch (e.type) {
    case "line": {
      if (s.solved || e.index > s.lines.length || e.index < 0) return;
      const lines = [...s.lines.slice(0, e.index), e.text];
      let r: Checked;
      try {
        r = checkWork(problem(s.problem).eq, lines);
      } catch (err) {
        // A line that belongs to another problem must not take the whole class down.
        if (err instanceof MathError) return;
        throw err;
      }
      s.lines = lines;
      s.firstWrong = r.firstWrong;
      s.diagnosis = r.diagnosis;
      s.solved = r.solved;
      s.lastAt = e.at;
      if (r.firstWrong === null) {
        s.track.push("right");
        s.misses = 0;
        s.asked = false;
      } else {
        s.track.push("wrong");
        s.misses++;
        s.mistakes.push(r.diagnosis!.kind);
      }
      if (s.solved) s.done.push({ problem: s.problem, mistakes: s.mistakes });
      return;
    }
    case "question":
      s.questions.push({ index: e.index, text: e.text, source: e.source, at: e.at });
      if (e.source === "teacher") s.asked = false;
      return;
    case "ask":
      s.asked = true;
      return;
    case "assign":
      s.assigned = e.problem;
      return;
    case "takeover":
      s.takeover = e.on;
      return;
    case "next": {
      const n = nextFor(s);
      if (!s.solved || !n) return;
      s.lastAt = e.at;
      start(s, n.problem);
    }
  }
}

/** The next problem: the teacher's choice when there is one, otherwise the automatic pick. */
export function nextFor(s: Student): (Pick & { by: "teacher" | "auto" }) | null {
  if (s.assigned) return { problem: s.assigned, reason: "Chosen by the teacher", by: "teacher" };
  const p = pickNext(s.solved ? s.done : [...s.done, { problem: s.problem, mistakes: s.mistakes }]);
  return p && { ...p, by: "auto" };
}

export type Status = "stuck" | "mistake" | "working" | "solved";
export function status(s: Student): Status {
  if (s.solved) return "solved";
  if (s.asked || s.misses >= STUCK_AFTER) return "stuck";
  return s.firstWrong !== null ? "mistake" : "working";
}

/** What the class is getting wrong right now, most common first. */
export function classMistakes(students: Student[]): { kind: Kind; label: string; students: Student[] }[] {
  const by = new Map<Kind, Student[]>();
  for (const s of students) if (s.diagnosis) by.set(s.diagnosis.kind, [...(by.get(s.diagnosis.kind) ?? []), s]);
  return [...by].map(([kind, ss]) => ({ kind, label: KINDS[kind].label, students: ss })).sort((a, b) => b.students.length - a.students.length);
}

/** A question is due when the current wrong line has none yet for this try. */
export const questionDue = (s: Student) =>
  s.firstWrong !== null && !s.takeover && s.misses <= STUCK_AFTER && s.questions.filter((x) => x.index === s.firstWrong && x.at >= s.lastAt).length === 0;
