// Practice equations. "our" ones are from Open Up Resources 6-8 Math, Grade 8 Unit 4 (CC BY 4.0); "own" ones were written for this app.
export type Skill = "one-step" | "two-step" | "combine" | "negatives" | "both-sides" | "distribute" | "fractions" | "special";
export const SKILL_LABEL: Record<Skill, string> = {
  "one-step": "One-step equations",
  "two-step": "Two-step equations",
  combine: "Combining like terms",
  negatives: "Negative coefficients",
  "both-sides": "Variables on both sides",
  distribute: "Parentheses",
  fractions: "Fractions",
  special: "No solution or all numbers",
};
export type Problem = { id: string; eq: string; skill: Skill; level: 1 | 2 | 3 | 4; from: "our" | "own" };

const p = (id: string, eq: string, skill: Skill, level: Problem["level"], from: Problem["from"]): Problem => ({ id, eq, skill, level, from });

export const PROBLEMS: Problem[] = [
  p("os1", "4x = 28", "one-step", 1, "own"),
  p("os2", "x/3 = 5", "one-step", 1, "own"),
  p("os3", "7x = 3.25", "one-step", 1, "our"),
  p("ts1", "2x + 7 = 15", "two-step", 1, "own"),
  p("ts2", "3x + 11 = 11", "two-step", 1, "our"),
  p("ts3", "5x - 8 = 27", "two-step", 1, "own"),
  p("cb1", "5x - 2x + 4 = 19", "combine", 2, "own"),
  p("cb2", "6n + 3 - 2n = 23", "combine", 2, "own"),
  p("cb3", "8 + 7y - 3 - 4y = 20", "combine", 2, "own"),
  p("ng1", "9 - 4x = 4", "negatives", 2, "our"),
  p("ng2", "-8 + 5x = -20", "negatives", 2, "our"),
  p("ng3", "14 - 3x = 29", "negatives", 2, "own"),
  p("bs1", "4x - 5 = 2 - x", "both-sides", 3, "our"),
  p("bs2", "3y - 4 = 6 - 2y", "both-sides", 3, "our"),
  p("bs3", "-3w - 4 = w + 3", "both-sides", 3, "our"),
  p("bs4", "9 - 7w = 8w + 8", "both-sides", 3, "our"),
  p("ds1", "3(x - 5) = 6", "distribute", 2, "our"),
  p("ds2", "2(x + 5) = 3x + 1", "distribute", 3, "our"),
  p("ds3", "3(n + 2) = 9(6 - n)", "distribute", 3, "our"),
  p("ds4", "3x - 6 = 4(2 - 3x) - 8x", "distribute", 3, "our"),
  p("ds5", "-2(3x - 5) = 4(x + 3) + 8", "distribute", 4, "our"),
  p("ds6", "3d + 16 = -2(5 - 3d)", "distribute", 4, "our"),
  p("ds7", "2k - 3(4 - k) = 3k + 4", "distribute", 4, "our"),
  p("fr1", "(1/2)z + 6 = (3/2)(z + 6)", "fractions", 4, "our"),
  p("fr2", "x/2 + 3 = 8", "fractions", 3, "own"),
  p("fr3", "(1/3)(z + 4) - 6 = (2/3)(5 - z)", "fractions", 4, "our"),
  p("sp1", "2(x + 3) = 2x + 6", "special", 3, "own"),
  p("sp2", "3x + 4 = 3(x + 2)", "special", 3, "own"),
];

export const problem = (id: string): Problem => {
  const hit = PROBLEMS.find((x) => x.id === id);
  if (!hit) throw new Error(`unknown problem ${id}`);
  return hit;
};
