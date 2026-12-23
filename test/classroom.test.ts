import assert from "node:assert/strict";
import { test } from "node:test";
import { classMistakes, fold, nextFor, questionDue, status, type Event } from "../shared/classroom";
import { questionProblems } from "../shared/guard";
import { PROBLEMS } from "../shared/problems";
import { parseLine, solve } from "../shared/algebra";
import { WRITTEN } from "../shared/questions";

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

test("the guard blocks answers, new numbers and instructions", () => {
  const p = "2x + 7 = 15";
  const l = ["2x = 22"];
  for (const bad of [
    "Is x = 4?", "What if 2x = 8?", "Did you mean 15 - 7?  Is that 8?", "You should subtract 7, right?", "Should the right side be 8?", "Look at the 7.",
    "Do you see that the answer is 4?", "What is 15 minus 7, which equals 8?", "What is 2x = 15 - 7?",
  ]) assert.notDeepEqual(questionProblems(bad, p, l), [], bad);
  for (const good of [
    "What did you do to the 7 on the left, and what happened to the 15 on the right?", "How did 2x + 7 = 15 turn into 2x = 22?", "In 2x + 7 = 15, which operation undoes the + 7?",
  ]) assert.deepEqual(questionProblems(good, p, l), [], good);
  assert.notDeepEqual(questionProblems("Is it always true?", "2(x + 3) = 2x + 6", ["no solution"]), []);
});

test("every written question passes the guard", () => {
  for (const [kind, qs] of Object.entries(WRITTEN)) for (const question of qs) assert.deepEqual(questionProblems(question, "2x + 7 = 15", ["2x = 22"]), [], `${kind}: ${question}`);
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
