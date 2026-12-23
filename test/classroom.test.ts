import assert from "node:assert/strict";
import { test } from "node:test";
import { classMistakes, fold, nextFor, questionDue, status, type Event } from "../shared/classroom";
import { lineProblem } from "../shared/check";
import { questionProblems } from "../shared/guard";
import { PROBLEMS } from "../shared/problems";
import { parseLine, solve } from "../shared/algebra";
import { WRITTEN, WRITTEN_CLAIM, prepared } from "../shared/questions";

let t = 0;
const ev = (e: object) => ({ at: ++t, student: "a", ...e }) as Event;
const line = (index: number, text: string) => ev({ type: "line", index, text });
const join = ev({ type: "join", name: "Ana" });

test("a wrong line is replaced, not stacked", () => {
  const s = fold([join, line(0, "2x = 22"), line(0, "2x = 8"), line(1, "x = 4")]).get("a")!;
  assert.deepEqual(s.lines, ["2x = 8", "x = 4"]);
  assert.deepEqual(s.track, ["wrong", "right", "right"]);
  assert.equal(status(s), "solved");
});

test("three misses on one step, or asking, means stuck", () => {
  const three = [join, line(0, "2x = 22"), line(0, "2x = 21"), line(0, "2x = 20")];
  assert.equal(status(fold(three.slice(0, 3)).get("a")!), "mistake");
  assert.equal(status(fold(three).get("a")!), "stuck");
  assert.equal(status(fold([join, ev({ type: "ask" })]).get("a")!), "stuck");
  assert.equal(classMistakes([...fold(three).values()]).length, 1);
});

test("the next problem follows the mistake, and the teacher can change it", () => {
  const solved = [join, line(0, "2x = 22"), line(0, "2x = 8"), line(1, "x = 4")];
  const auto = nextFor(fold(solved).get("a")!)!;
  assert.equal(PROBLEMS.find((p) => p.id === auto.problem)!.skill, "both-sides");
  const chosen = fold([...solved, ev({ type: "assign", problem: "fr2" }), ev({ type: "next" })]).get("a")!;
  assert.equal(chosen.problem, "fr2");
  assert.equal(chosen.assigned, null);
  const clean = nextFor(fold([join, line(0, "2x = 8"), line(1, "x = 4")]).get("a")!)!;
  assert.equal(PROBLEMS.find((p) => p.id === clean.problem)!.level, 2);
});

test("a question is due once per wrong try, and never while the teacher has taken over", () => {
  const wrong = [join, line(0, "2x = 22")];
  assert.ok(questionDue(fold(wrong).get("a")!));
  const asked = [...wrong, ev({ type: "question", index: 0, text: "?", source: "claude" })];
  assert.ok(!questionDue(fold(asked).get("a")!));
  assert.ok(questionDue(fold([...asked, line(0, "2x = 21")]).get("a")!));
  assert.ok(!questionDue(fold([ev({ type: "join", name: "Ana" }), ev({ type: "takeover", on: true }), line(0, "2x = 22")]).get("a")!));
});

const LEAKS: [problem: string, lines: string[], questions: string[]][] = [
  ["2x + 7 = 15", ["2x = 22"], ["Is x = 4?", "Is x four?", "What if 2x = 8?", "2x = 15 - 7. Do you see why?", "Is it 2x equals 15 minus 7?", "Would 4 work for x?", "Is 4 the value of x?", "Shouldn't you subtract 7 from 15?", "Why not subtract 7 from the right side too?", "Isn't 2x equal to 15 - 7?", "You should subtract 7, right?", "Should the right side be 8?", "Look at the 7.", "What is 15 minus 7, which equals 8?", "Subtract 7 from both sides, so what is on the right?", "What is 7? And 15?"]],
  ["3y - 4 = 6 - 2y", ["5y - 4 = 6", "5y = 2"], ["The answer is 2. Can you see why?", "y = 2. Can you see why?", "Could y be 2?", "Is y=2?", "Would 2 work for y?", "Is y two?", "Add 4 to both sides, so what is on the right?"]],
  ["-2(3x - 5) = 4(x + 3) + 8", ["-6x - 10 = 4x + 12 + 8"], ["-6x + 10 = 4x + 12 + 8. Do you see why?", "Should it say -6x + 10 on the left?", "Would + 10 make more sense?"]],
  ["3x + 4 = 3(x + 2)", ["3x + 4 = 3x + 2"], ["Is there really no answer?", "Can the two sides never be equal?", "Are there no such x?"]],
  ["4x - 5 = 2 - x", ["3x - 5 = 2"], ["Is x equal to 7 over 5?", "Is x seven fifths?", "Is x 7 divided by 5?"]],
  ["2(x + 3) = 2x + 6", ["2x + 6 = 2x + 6", "no solution"], ["Does every x work?", "Is it true for all x?"]],
];
const FINE: typeof LEAKS = [
  ["2x + 7 = 15", ["2x = 22"], ["What did you do to the 7 on the left, and what happened to the 15 on the right?", "How did 2x + 7 = 15 turn into 2x = 22?", "In 2x + 7 = 15, which operation undoes the + 7?", "Look at line 1 again. Where did the 22 come from?", "Why did you add 7 instead of taking it away?"]],
  ["3y - 4 = 6 - 2y", ["5y - 4 = 6", "5y = 2"], ["How did 6 become 2?", "Where did the - 4 go between 5y - 4 = 6 and 5y = 2?"]],
  ["3y - 4 = 6 - 2y", ["y - 4 = 6"], ["How did the 2y on the right change the 3y on the left?"]],
  ["9 - 4x = 4", ["5x = 4"], ["How do these two lines differ?", "What tells you whether those two are the same kind of thing?", "What do the two sides look like after lines 1 and 2?"]],
  ["-2(3x - 5) = 4(x + 3) + 8", ["-6x - 10 = 4x + 12 + 8"], ["In line 1, what is -2 times -5?", "What happens to the sign when -2 multiplies - 5?", "What does a negative times a negative give you?"]],
];
test("the guard blocks answers, corrected lines, new numbers and instructions", () => {
  for (const [p, l, qs] of LEAKS) for (const x of qs) assert.notDeepEqual(questionProblems(x, p, l), [], x);
});
test("the guard lets ordinary questions through", () => {
  for (const [p, l, qs] of FINE) for (const x of qs) assert.deepEqual(questionProblems(x, p, l), [], x);
});

test("asking the teacher doesn't earn another question, and a stray line can't break the class", () => {
  const asked = [join, line(0, "2x = 22"), ev({ type: "question", index: 0, text: "?", source: "claude" }), ev({ type: "ask" })];
  assert.ok(!questionDue(fold(asked).get("a")!));
  assert.deepEqual(fold([join, line(0, "9y = 3")]).get("a")!.lines, []);
});

test("a rounded answer is sent back for a fraction, not marked wrong", () => {
  assert.match(lineProblem("7x = 3.25", [], "x = 0.4643")!, /rounded/);
  for (const x of ["0.46 = x", "x = 0.5", "x = 0.46"]) assert.match(lineProblem("7x = 3.25", [], x)!, /rounded/, x);
  assert.match(lineProblem("15w = 1", [], "w = 0.06")!, /rounded/);
  assert.equal(lineProblem("2x + 7 = 15", [], "x = 4.5"), null);
  assert.equal(lineProblem("7x = 3.25", [], "x = 0.47"), null);
  assert.equal(lineProblem("2x = 9", [], "x = 4.50"), null);
});

test("every written question passes the guard", () => {
  for (const [kind, qs] of Object.entries(WRITTEN)) for (const question of qs) assert.deepEqual(questionProblems(question, "2x + 7 = 15", ["2x = 22"]), [], `${kind}: ${question}`);
});

test("a wrong conclusion gets its own questions, and can be quoted back", () => {
  const p = "2(x + 3) = 2x + 6", l = ["2x + 6 = 2x + 6", "no solution"];
  assert.equal(prepared(l[1], null, 0), WRITTEN_CLAIM[0]);
  for (const x of [...WRITTEN_CLAIM, 'You wrote "no solution". What do the two sides of the line above look like?']) assert.deepEqual(questionProblems(x, p, l), [], x);
  assert.notDeepEqual(questionProblems("Would any number work in the line above?", p, l), []);
  assert.notDeepEqual(questionProblems("Could it be that there is no solution?", "x + 1 = x + 2", ["any number"]), []);
});

test("every practice problem parses and has a unique id", () => {
  assert.equal(new Set(PROBLEMS.map((p) => p.id)).size, PROBLEMS.length);
  for (const p of PROBLEMS) assert.equal(solve(parseLine(p.eq)).kind === "one", p.skill !== "special", p.eq);
});

test("the sample class replays through the same checker and ends where it should", async () => {
  const { sampleEvents } = await import("../shared/sample");
  const all = sampleEvents(1_000_000);
  const at = (sec: number) => fold(all.filter((e) => e.at <= 1_000_000 + sec * 1000));
  const now = at(0);
  assert.deepEqual([...now.values()].map((s) => [s.name, status(s)]), [["You", "mistake"], ["Maya", "mistake"], ["Jordan", "stuck"], ["Priya", "working"], ["Leo", "mistake"], ["Sam", "mistake"], ["Noor", "working"], ["Eli", "solved"]]);
  assert.equal(classMistakes([...now.values()])[0].kind, "distribute-sign");
  const end = at(200);
  assert.deepEqual([...end.values()].filter((s) => s.solved).map((s) => s.name), ["Maya", "Priya", "Leo", "Noor", "Eli"]);
});
