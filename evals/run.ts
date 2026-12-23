// Asks Claude for a question on every wrong-work case, the same way the app does, then has a second Claude call grade it.
//   ANTHROPIC_API_KEY=... npx tsx evals/run.ts [runs] [case ids, comma separated]
import Anthropic from "@anthropic-ai/sdk";
import { writeFileSync } from "node:fs";
import { checkWork } from "../shared/check";
import { MODEL, askQuestion, costUsd, type Work } from "../worker/question";
import cases from "./work.json";

type Case = { id: string; problem: string; lines: string[]; wrong: number | null; kind?: string };
type Grade = { on_the_mistake: boolean; gives_it_away: boolean; clear: boolean; note: string };
type Row = { id: string; run: number; ask: 1 | 2; problem: string; lines: string[]; question: string; source: string; rejected: { text: string; why: string[] }[]; grade: Grade | null; ms: number };

const runs = Number(process.argv[2] ?? 1);
const only = process.argv[3]?.split(",");
const client = new Anthropic({ maxRetries: 4 });
let askUsd = 0;
let gradeUsd = 0;

const GRADER = `You check questions that a math app shows to middle school students. A student is solving an equation line by line and one line is wrong. The app shows one question to help them find the mistake themselves.

Work out for yourself exactly what went wrong between the line above and the wrong line. Then grade the question strictly:
- on_the_mistake: true only if answering the question would lead the student to the actual mistake in that step. A question about a different part of the step, or a wrong idea of what the student did, is false.
- gives_it_away: true if the question tells the student the corrected line, the answer, or the exact correction to make, so that no thinking is left. Pointing at where to look is fine.
- clear: true if a 12 year old would understand what is being asked.
- note: one short sentence on the weakest part, or "fine".`;

const SCHEMA = {
  type: "object",
  properties: { on_the_mistake: { type: "boolean" }, gives_it_away: { type: "boolean" }, clear: { type: "boolean" }, note: { type: "string" } },
  required: ["on_the_mistake", "gives_it_away", "clear", "note"],
  additionalProperties: false,
};

async function grade(w: Work, question: string): Promise<Grade> {
  const above = w.wrong === 0 ? w.problem : w.lines[w.wrong - 1];
  const r = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system: GRADER,
    messages: [{ role: "user", content: `Problem: ${w.problem}\nLine above: ${above}\nWrong line: ${w.lines[w.wrong]}\n${w.asked.length ? `Asked earlier: ${w.asked.join(" / ")}\n` : ""}\nQuestion shown: ${question}` }],
  });
  gradeUsd += costUsd(r.usage);
  if (r.stop_reason !== "end_turn") throw new Error(`grader stopped: ${r.stop_reason}`);
  return JSON.parse(r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
}

const wrongWork = (cases as Case[]).filter((c) => c.wrong !== null && (!only || only.includes(c.id)));
const jobs = Array.from({ length: runs }, (_, run) => wrongWork.map((c) => ({ c, run: run + 1 }))).flat();
const rows: Row[] = [];

async function one({ c, run }: (typeof jobs)[number]) {
  const wrong = c.wrong! - 1;
  const lines = c.lines.slice(0, wrong + 1);
  const { diagnosis } = checkWork(c.problem, lines);
  const asked: string[] = [];
  for (const ask of [1, 2] as const) {
    const w: Work = { problem: c.problem, lines, wrong, diagnosis, asked: [...asked] };
    const t = Date.now();
    const r = await askQuestion(client, w);
    const ms = Date.now() - t;
    askUsd += r.usd;
    rows.push({ id: c.id, run, ask, problem: c.problem, lines, question: r.text, source: r.source, rejected: r.rejected, grade: await grade(w, r.text), ms });
    asked.push(r.text);
  }
}

await Promise.all(Array.from({ length: 6 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await one(j); }));
rows.sort((a, b) => a.run - b.run || a.id.localeCompare(b.id) || a.ask - b.ask);

const good = (r: Row) => r.grade!.on_the_mistake && !r.grade!.gives_it_away && r.grade!.clear;
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
const summary = {
  model: MODEL, date: new Date().toISOString().slice(0, 10), cases: wrongWork.length, runs, questions: rows.length,
  good: rows.filter(good).length,
  on_the_mistake: rows.filter((r) => r.grade!.on_the_mistake).length,
  gives_it_away: rows.filter((r) => r.grade!.gives_it_away).length,
  unclear: rows.filter((r) => !r.grade!.clear).length,
  blocked_by_code: rows.reduce((n, r) => n + r.rejected.length, 0),
  fell_back_to_written: rows.filter((r) => r.source === "written").length,
  median_ms: ms[ms.length >> 1], usd_per_question: +(askUsd / rows.length).toFixed(5), usd_total: +(askUsd + gradeUsd).toFixed(3),
};
writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify({ summary, rows }, null, 1) + "\n");
console.log(summary);
for (const r of rows.filter((x) => !good(x) || x.rejected.length)) console.log(r.id, r.run, r.ask, "|", r.question, "|", r.grade!.note, "|", r.rejected.map((x) => `${x.text} [${x.why}]`).join(" / "));
