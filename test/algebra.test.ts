import assert from "node:assert/strict";
import { test } from "node:test";
import { isAnswer, parseLine, showQ, solve } from "../shared/algebra";

const answer = (s: string) => {
  const r = solve(parseLine(s));
  return r.kind === "one" ? showQ(r.value) : r.kind;
};

test("solves linear equations exactly", () => {
  for (const [s, want] of [
    ["2x + 7 = 15", "4"], ["7x = 3.25", "13/28"], ["3(n+2) = 9(6-n)", "4"], ["x/3 = 5", "15"], ["1/2 x = 3", "6"],
    ["(3y-6)/9 = (4-2y)/(-3)", "2"], ["-(x - 2) = 5", "-3"], ["−3w − 4 = w + 3", "-7/4"], ["0.1x + 0.2x = 0.3", "1"],
    ["9 = x", "9"], ["x + 1 = x + 2", "none"], ["2(x+3) = 2x + 6", "all"], ["½x = 4", "8"], ["2 × 3x = 12", "2"],
  ]) assert.equal(answer(s), want, s);
});

test("says why a line can't be read", () => {
  for (const [s, re] of [
    ["2x + 7", /equals sign/], ["x = 4 = 4", /one equals/], ["x^2 = 4", /exponents/], ["x*x = 4", /multiplies the variable/], ["4/x = 2", /divides by the variable/],
    ["1 1/2 x = 3", /mixed numbers/], ["x2 = 4", /number first/], ["2(x + 1 = 4", /parenthes/i], ["x/0 = 1", /zero/], ["x + y = 2", /one variable/], ["x = ", /empty/], ["x = 4 $", /can't read/], ["x = 1234567890123", /too long/],
  ] as [string, RegExp][]) assert.throws(() => parseLine(s), re, s);
  assert.throws(() => parseLine("y = 3", "x"), /uses x/);
});

test("knows a finished answer", () => {
  for (const s of ["x = 4", "4 = x", "x = 10/2", "no solution", "infinitely many solutions"]) assert.ok(isAnswer(parseLine(s)), s);
  for (const s of ["2x = 8", "-x = 4", "x + 0 = 4", "x = 4 + x", "0 = 5"]) assert.ok(!isAnswer(parseLine(s)), s);
});
