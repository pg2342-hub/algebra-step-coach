// Takes every practice problem, writes a correct solution, then breaks one line at a time in a way
// that changes the solution. The checker has to name that exact line every time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ONE, add, eq, parseLine, q, showQ, solve, sub, type Equation, type Lin, type Q } from "../shared/algebra";
import { checkWork } from "../shared/check";
import { PROBLEMS } from "../shared/problems";

const side = (p: Lin, v: string) => `(${showQ(p.a)})${v} + (${showQ(p.b)})`;

test("finds every planted wrong line", () => {
  let planted = 0;
  for (const p of PROBLEMS) {
    const e = parseLine(p.eq) as Equation;
    const v = e.variable!;
    const s = solve(e);
    if (s.kind !== "one") continue;
    const a = sub(e.L.a, e.R.a);
    const steps: [Lin, Lin][] = [
      [e.L, e.R],
      [{ a, b: e.L.b }, { a: q(0), b: e.R.b }],
      [{ a, b: q(0) }, { a: q(0), b: sub(e.R.b, e.L.b) }],
      [{ a: ONE, b: q(0) }, { a: q(0), b: s.value }],
    ];
    const good = steps.map(([l, r]) => `${side(l, v)} = ${side(r, v)}`);
    assert.equal(checkWork(p.eq, good).firstWrong, null, p.eq);
    good.forEach((_, i) => {
      for (const by of [1, -1, 2, 10] as const) {
        for (const part of ["b", "a"] as const) {
          const [l, r] = steps[i];
          const broken: Lin = { ...l, [part]: add(l[part], q(by)) as Q };
          const line = `${side(broken, v)} = ${side(r, v)}`;
          const after = solve(parseLine(line));
          if (after.kind === "one" && eq(after.value, s.value)) continue; // still a true line, for example when the solution is 0
          planted++;
          assert.equal(checkWork(p.eq, [...good.slice(0, i), line, ...good.slice(i + 1)]).firstWrong, i, `${p.eq} | ${line}`);
        }
      }
    });
  }
  assert.ok(planted > 700, `only ${planted} planted`);
  console.log(`planted wrong lines found: ${planted} of ${planted}`);
});
