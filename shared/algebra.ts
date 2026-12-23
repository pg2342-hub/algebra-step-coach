// Exact arithmetic and a small parser for one-variable linear equations. No floating point anywhere.

export type Q = { n: bigint; d: bigint };

const abs = (a: bigint) => (a < 0n ? -a : a);
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? abs(a) : gcd(b, a % b));

export function q(n: bigint | number, d: bigint | number = 1): Q {
  let a = BigInt(n);
  let b = BigInt(d);
  if (b === 0n) throw new MathError("That line divides by zero.");
  if (b < 0n) [a, b] = [-a, -b];
  const g = gcd(a, b) || 1n;
  return { n: a / g, d: b / g };
}
export const ZERO = q(0);
export const ONE = q(1);
export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const neg = (a: Q) => q(-a.n, a.d);
export const sub = (a: Q, b: Q) => add(a, neg(b));
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const eq = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const isZero = (a: Q) => a.n === 0n;
export const showQ = (a: Q) => (a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`);

/** a*x + b */
export type Lin = { a: Q; b: Q };
export const lin = (a: Q, b: Q): Lin => ({ a, b });
export const addL = (p: Lin, r: Lin) => lin(add(p.a, r.a), add(p.b, r.b));
export const subL = (p: Lin, r: Lin) => lin(sub(p.a, r.a), sub(p.b, r.b));
export const scale = (p: Lin, k: Q) => lin(mul(p.a, k), mul(p.b, k));
export const eqL = (p: Lin, r: Lin) => eq(p.a, r.a) && eq(p.b, r.b);

/** An error whose message can be shown to a student as it is. */
export class MathError extends Error {}

export type Node =
  | { t: "num"; v: Q }
  | { t: "var" }
  | { t: "neg"; x: Node }
  | { t: "add" | "sub" | "mul" | "div"; l: Node; r: Node };

type Token = { k: "num"; v: Q } | { k: "var"; v: string } | { k: "op"; v: string };

const MAX_CHARS = 120;

function tokenize(src: string): Token[] {
  const s = src
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[×·∙]/g, "*")
    .replace(/÷/g, "/")
    .replace(/½/g, "(1/2)")
    .replace(/⅓/g, "(1/3)")
    .replace(/¼/g, "(1/4)")
    .replace(/[[{]/g, "(")
    .replace(/[\]}]/g, ")");
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+(\.\d+)?|\.\d+)/.exec(s.slice(i));
    if (m) {
      const [whole, frac = ""] = m[0].split(".");
      if (whole.length + frac.length > 12) throw new MathError("That number is too long.");
      out.push({ k: "num", v: q(BigInt((whole || "0") + frac), 10n ** BigInt(frac.length)) });
      i += m[0].length;
    } else if (/[a-z]/i.test(c)) {
      out.push({ k: "var", v: c.toLowerCase() });
      i++;
    } else if ("+-*/()=".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
    } else if (c === "^") {
      throw new MathError("This app only handles equations without exponents.");
    } else {
      throw new MathError(`I can't read "${c}" in that line.`);
    }
  }
  return out;
}

class Parser {
  private i = 0;
  constructor(private ts: Token[]) {}
  private op(v: string) {
    const t = this.ts[this.i];
    if (t?.k === "op" && t.v === v) { this.i++; return true; }
    return false;
  }
  whole(): Node {
    if (!this.ts.length) throw new MathError("One side of the equation is empty.");
    const n = this.sum();
    if (this.i < this.ts.length) throw new MathError("Check the parentheses in that line.");
    return n;
  }
  private sum(): Node {
    let l = this.product();
    for (;;) {
      if (this.op("+")) l = { t: "add", l, r: this.product() };
      else if (this.op("-")) l = { t: "sub", l, r: this.product() };
      else return l;
    }
  }
  private product(): Node {
    let l = this.unary();
    for (;;) {
      const prev = this.ts[this.i - 1];
      const next = this.ts[this.i];
      if (this.op("*")) l = { t: "mul", l, r: this.unary() };
      else if (this.op("/")) l = { t: "div", l, r: this.unary() };
      else if (next && (next.k === "var" || (next.k === "op" && next.v === "("))) l = { t: "mul", l, r: this.atom() };
      // "1 1/2" and "x2" could mean two things, so ask instead of guessing.
      else if (next?.k === "num") throw new MathError(prev?.k === "num" ? "Write mixed numbers as one fraction, like 3/2." : "Put the number first, like 2x, or add a sign between them.");
      else return l;
    }
  }
  private unary(): Node {
    if (this.op("-")) return { t: "neg", x: this.unary() };
    if (this.op("+")) return this.unary();
    return this.atom();
  }
  private atom(): Node {
    const t = this.ts[this.i];
    if (!t) throw new MathError("That line looks unfinished.");
    if (t.k === "num") { this.i++; return { t: "num", v: t.v }; }
    if (t.k === "var") { this.i++; return { t: "var" }; }
    if (this.op("(")) {
      const n = this.sum();
      if (!this.op(")")) throw new MathError("A parenthesis is missing.");
      return n;
    }
    throw new MathError("That line looks unfinished.");
  }
}

export function evalLin(n: Node): Lin {
  switch (n.t) {
    case "num": return lin(ZERO, n.v);
    case "var": return lin(ONE, ZERO);
    case "neg": return scale(evalLin(n.x), q(-1));
    case "add": return addL(evalLin(n.l), evalLin(n.r));
    case "sub": return subL(evalLin(n.l), evalLin(n.r));
    case "mul": {
      const l = evalLin(n.l);
      const r = evalLin(n.r);
      if (isZero(l.a)) return scale(r, l.b);
      if (isZero(r.a)) return scale(l, r.b);
      throw new MathError("That line multiplies the variable by itself, which this kind of equation never needs.");
    }
    case "div": {
      const r = evalLin(n.r);
      if (!isZero(r.a)) throw new MathError("That line divides by the variable, which this kind of equation never needs.");
      return scale(evalLin(n.l), div(ONE, r.b));
    }
  }
}

export type Equation = { kind: "equation"; text: string; variable: string | null; left: Node; right: Node; L: Lin; R: Lin };
export type Claim = { kind: "none" | "all"; text: string };
export type Line = Equation | Claim;

/** Reads one line of work: an equation, or "no solution" / "all numbers". */
export function parseLine(raw: string, variable?: string): Line {
  const text = raw.trim();
  if (!text) throw new MathError("Type a line first.");
  if (text.length > MAX_CHARS) throw new MathError("That line is too long.");
  if (/^no\s+solutions?\.?$/i.test(text)) return { kind: "none", text };
  if (/^(all|any|every)\s+(real\s+)?(numbers?|values?)\.?$|^infinite(ly)?\s+(many\s+)?solutions?\.?$/i.test(text)) return { kind: "all", text };
  const ts = tokenize(text);
  const at = ts.flatMap((t, i) => (t.k === "op" && t.v === "=" ? [i] : []));
  if (at.length === 0) throw new MathError("Write the whole equation, with an equals sign.");
  if (at.length > 1) throw new MathError("Use one equals sign per line.");
  const names = [...new Set(ts.flatMap((t) => (t.k === "var" ? [t.v] : [])))];
  if (names.length > 1) throw new MathError("Use one variable.");
  if (variable && names.length && names[0] !== variable) throw new MathError(`This problem uses ${variable}, not ${names[0]}.`);
  const left = new Parser(ts.slice(0, at[0])).whole();
  const right = new Parser(ts.slice(at[0] + 1)).whole();
  return { kind: "equation", text, variable: names[0] ?? null, left, right, L: evalLin(left), R: evalLin(right) };
}

export type Solution = { kind: "one"; value: Q } | { kind: "none" } | { kind: "all" };

export function solve(line: Line): Solution {
  if (line.kind !== "equation") return { kind: line.kind };
  const a = sub(line.L.a, line.R.a);
  const b = sub(line.R.b, line.L.b);
  if (!isZero(a)) return { kind: "one", value: div(b, a) };
  return { kind: isZero(b) ? "all" : "none" };
}

export const sameSolution = (p: Solution, r: Solution) =>
  p.kind === "one" && r.kind === "one" ? eq(p.value, r.value) : p.kind === r.kind;

/** True when the line is a finished answer: x = 4, 4 = x, "no solution" or "all numbers". */
export function isAnswer(line: Line): boolean {
  if (line.kind !== "equation") return true;
  const bare = (n: Node, p: Lin, o: Lin) => n.t === "var" && eqL(p, lin(ONE, ZERO)) && isZero(o.a);
  return bare(line.left, line.L, line.R) || bare(line.right, line.R, line.L);
}
