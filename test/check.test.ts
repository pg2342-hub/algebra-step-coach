import assert from "node:assert/strict";
import { test } from "node:test";
import { lineProblem, checkWork } from "../shared/check";
import work from "../evals/work.json";

for (const w of work as { id: string; problem: string; lines: string[]; wrong: number | null; kind?: string }[]) {
  test(`${w.id}: ${w.problem} | ${w.lines.join(" | ")}`, () => {
    const r = checkWork(w.problem, w.lines);
    assert.equal(r.firstWrong, w.wrong === null ? null : w.wrong - 1);
    if (w.kind) assert.equal(r.diagnosis?.kind, w.kind);
  });
}

test("asks for a new line when nothing changed", () => {
  assert.match(lineProblem("2x + 7 = 15", [], "2x+7=15")!, /same as the line above/);
  assert.equal(lineProblem("2x + 7 = 15", [], "2x = 8"), null);
  assert.match(lineProblem("2x + 7 = 15", [], "y = 4")!, /uses x/);
});
