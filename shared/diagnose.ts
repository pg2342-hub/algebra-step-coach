// Names the likely mistake behind a wrong line. Each rule replays one well-known mistake on the line
// above; if the result is exactly what the student wrote, that is the mistake we report.
import { ONE, ZERO, add, addL, div, eq, eqL, evalLin, isZero, lin, mul, neg, q, scale, solve, sameSolution, sub, subL, type Equation, type Lin, type Node, type Q } from "./algebra";

export const KINDS = {
  "distribute-sign": { label: "Lost a negative when distributing", skill: "distribute" },
  "distribute-part": { label: "Multiplied only part of the parentheses", skill: "distribute" },
  "move-sign": { label: "Moved a term without changing its sign", skill: "both-sides" },
  "one-side": { label: "Changed only one side", skill: "two-step" },
  "unlike-terms": { label: "Combined a number with a variable term", skill: "combine" },
  "combine-sign": { label: "Sign slip when combining like terms", skill: "combine" },
  "scale-part": { label: "Multiplied or divided only some terms", skill: "two-step" },
  "wrong-inverse": { label: "Undid multiplication the wrong way", skill: "one-step" },
  "divide-sign": { label: "Lost a negative sign", skill: "negatives" },
  arithmetic: { label: "Arithmetic slip", skill: null },
  other: { label: "Not a pattern the app knows", skill: null },
} as const;
export type Kind = keyof typeof KINDS;
/** exact: the replayed mistake gives the student's line. likely: it gives an equation with the same solution. */
export type Diagnosis = { kind: Kind; sure: "exact" | "likely" | "unknown" };

type Pair = { L: Lin; R: Lin };
type Candidate = Pair & { kind: Kind };

/** Splits a side into its added terms, carrying signs: 5 - 2(x + 1) gives 5 and -2(x + 1). */
type Term = { k: Q; node: Node };
function terms(n: Node, k: Q = ONE): Term[] {
  if (n.t === "add") return [...terms(n.l, k), ...terms(n.r, k)];
  if (n.t === "sub") return [...terms(n.l, k), ...terms(n.r, neg(k))];
  if (n.t === "neg") return terms(n.x, neg(k));
  if (n.t === "mul") {
    const l = evalLin(n.l);
    const r = evalLin(n.r);
    if (isZero(l.a) && !isZero(r.a)) return [{ k: mul(k, l.b), node: n.r }];
    if (isZero(r.a) && !isZero(l.a)) return [{ k: mul(k, r.b), node: n.l }];
  }
  if (n.t === "div") {
    const r = evalLin(n.r);
    if (!isZero(evalLin(n.l).a)) return [{ k: mul(k, div(ONE, r.b)), node: n.l }];
  }
  return [{ k, node: n }];
}
const value = (t: Term) => scale(evalLin(t.node), t.k);
const total = (ls: Lin[]) => ls.reduce(addL, lin(ZERO, ZERO));

function distributing(side: Node, buggy: (parts: Lin[], k: Q) => Lin): Lin[] {
  const ts = terms(side);
  const groups = ts.map((t) => {
    const parts = terms(t.node);
    return parts.length > 1 && !eq(t.k, ONE) ? buggy(parts.map(value), t.k) : null;
  });
  const out: Lin[] = [];
  groups.forEach((g, i) => { if (g) out.push(total(ts.map((t, j) => (j === i ? g : value(t))))); });
  if (groups.filter(Boolean).length > 1) out.push(total(ts.map((t, j) => groups[j] ?? value(t))));
  return out;
}

function candidates(prev: Equation): Candidate[] {
  const out: Candidate[] = [];
  const { L, R } = prev;
  const put = (kind: Kind, l: Lin, r: Lin) => out.push({ kind, L: l, R: r });

  // With a positive number outside, there is only a negative to lose if a later term inside has one.
  const signLost = (ps: Lin[], k: Q) => {
    const flip = k.n < 0n || ps.slice(1).some((p) => p.a.n < 0n || p.b.n < 0n);
    return total(ps.map((p, i) => scale(p, i === 0 || !flip ? k : neg(k))));
  };
  const firstOnly = (ps: Lin[], k: Q) => total(ps.map((p, i) => (i === 0 ? scale(p, k) : p)));
  const firstSign = (ps: Lin[], k: Q) => total(ps.map((p, i) => scale(p, i === 0 && k.n < 0n ? neg(k) : k)));
  const noSign = (ps: Lin[], k: Q) => total(ps.map((p) => scale(p, k.n < 0n ? neg(k) : k)));
  for (const [kind, f] of [["distribute-sign", signLost], ["distribute-sign", firstSign], ["distribute-sign", noSign], ["distribute-part", firstOnly]] as const) {
    const ls = distributing(prev.left, f);
    const rs = distributing(prev.right, f);
    for (const l of ls) put(kind, l, R);
    for (const r of rs) put(kind, L, r);
    for (const l of ls) for (const r of rs) put(kind, l, r);
  }

  // Terms a student could move: every written term, and each side's combined x-term and constant.
  const parts = (n: Node, p: Lin) => [...terms(n).map(value), lin(p.a, ZERO), lin(ZERO, p.b)].filter((t) => !isZero(t.a) || !isZero(t.b));
  const left = parts(prev.left, L);
  const right = parts(prev.right, R);
  for (const t of left) put("move-sign", subL(L, t), addL(R, t));
  for (const t of right) put("move-sign", addL(L, t), subL(R, t));
  for (const t of [...left, ...right]) {
    for (const s of [t, scale(t, q(-1))]) {
      put("one-side", addL(L, s), R);
      put("one-side", L, addL(R, s));
    }
  }

  const unlike = (p: Lin) => (!isZero(p.a) && !isZero(p.b) ? lin(add(p.a, p.b), ZERO) : null);
  const uL = unlike(L);
  const uR = unlike(R);
  if (uL) put("unlike-terms", uL, R);
  if (uR) put("unlike-terms", L, uR);
  if (uL && uR) put("unlike-terms", uL, uR);

  const flips = (n: Node) => {
    const vs = terms(n).map(value);
    const like = (i: number) => vs.some((o, j) => j !== i && ((!isZero(vs[i].a) && !isZero(o.a)) || (!isZero(vs[i].b) && !isZero(o.b))));
    return vs.flatMap((v, i) => (like(i) ? [subL(total(vs), scale(v, q(2)))] : []));
  };
  for (const l of flips(prev.left)) put("combine-sign", l, R);
  for (const r of flips(prev.right)) put("combine-sign", L, r);

  // a*x = d, either way round.
  const ax = isZero(L.b) && isZero(R.a) ? [L.a, R.b] : isZero(R.b) && isZero(L.a) ? [R.a, L.b] : null;
  if (ax && !isZero(ax[0]) && !eq(ax[0], ONE)) {
    const [a, d] = ax;
    const x = lin(ONE, ZERO);
    const answer = (kind: Kind, v: Q) => put(kind, x, lin(ZERO, v));
    answer("divide-sign", neg(div(d, a)));
    answer("wrong-inverse", mul(d, a));
    answer("wrong-inverse", sub(d, a));
    answer("wrong-inverse", add(d, a));
    if (!isZero(d)) answer("wrong-inverse", div(a, d));
    if (a.d !== 1n) for (const v of [sub(d, q(a.d)), add(d, q(a.d)), div(d, q(a.d))]) answer("wrong-inverse", v);
  }

  // Collecting terms correctly but dropping the minus sign on the variable: 14 - 3x = 29 to 3x = 15.
  const a = sub(L.a, R.a);
  const b = sub(R.b, L.b);
  if (!isZero(a) && !isZero(b)) put("divide-sign", lin(neg(a), ZERO), lin(ZERO, b));
  // Collecting everything in one line, with one term keeping its old sign.
  if (!isZero(L.b) && !isZero(R.b)) put("move-sign", lin(a, ZERO), lin(ZERO, add(R.b, L.b)));
  if (!isZero(L.a) && !isZero(R.a)) put("move-sign", lin(add(L.a, R.a), ZERO), lin(ZERO, b));

  // Multiplying or dividing through by a number but missing some terms.
  const nums = [L.a, L.b, R.a, R.b];
  const factors: Q[] = [];
  for (const v of nums) {
    if (isZero(v)) continue;
    for (const k of [div(ONE, v), q(v.d), q(-1)]) if (!eq(k, ONE) && !factors.some((f) => eq(f, k))) factors.push(k);
  }
  for (const k of factors) {
    for (let mask = 1; mask < 15; mask++) {
      const missed = nums.some((v, i) => !isZero(v) && !(mask & (1 << i)));
      if (!missed) continue;
      const [a, b, c, d] = nums.map((v, i) => (mask & (1 << i) ? mul(v, k) : v));
      put("scale-part", lin(a, b), lin(c, d));
    }
  }
  return out;
}

/** Correct next lines a student might have been aiming for. */
function correctSteps(prev: Equation): Pair[] {
  const { L, R } = prev;
  const out: Pair[] = [{ L, R }];
  for (const t of [lin(L.a, ZERO), lin(ZERO, L.b), lin(R.a, ZERO), lin(ZERO, R.b)]) out.push({ L: subL(L, t), R: subL(R, t) });
  const s = solve(prev);
  if (s.kind === "one") {
    const a = sub(L.a, R.a);
    const b = sub(R.b, L.b);
    out.push({ L: lin(a, ZERO), R: lin(ZERO, b) }, { L: lin(ZERO, neg(b)), R: lin(neg(a), ZERO) }, { L: lin(ONE, ZERO), R: lin(ZERO, s.value) });
  }
  return out;
}

const samePair = (p: Pair, r: Pair) => (eqL(p.L, r.L) && eqL(p.R, r.R)) || (eqL(p.L, r.R) && eqL(p.R, r.L));

export function diagnose(prev: Equation, wrong: Equation): Diagnosis {
  const all = candidates(prev).filter((c) => !samePair(c, prev) && (solve(prev).kind === "none" || !sameSolution(solvePair(c), solve(prev))));
  const exact = all.find((c) => samePair(c, wrong));
  if (exact) return { kind: exact.kind, sure: "exact" };

  const w = [wrong.L.a, wrong.L.b, wrong.R.a, wrong.R.b];
  const oneOff = correctSteps(prev).some((c) => [[c.L, c.R], [c.R, c.L]].some(([l, r]) => {
    const v = [l.a, l.b, r.a, r.b];
    return v.filter((x, i) => !eq(x, w[i])).length === 1;
  }));
  if (oneOff) return { kind: "arithmetic", sure: "likely" };

  const target = solve(wrong);
  if (target.kind === "one") {
    const near = all.find((c) => c.kind !== "scale-part" && sameSolution(solvePair(c), target));
    if (near) return { kind: near.kind, sure: "likely" };
  }
  return { kind: "other", sure: "unknown" };
}

const solvePair = (p: Pair) => solve({ kind: "equation", text: "", variable: null, left: { t: "var" }, right: { t: "var" }, ...p });
