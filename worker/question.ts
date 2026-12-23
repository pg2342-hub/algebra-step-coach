// Asks Claude for one question about the first wrong line. Code picks the line and checks the question before anyone sees it.
import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessage, BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { KINDS, type Diagnosis } from "../shared/diagnose";
import { questionProblems } from "../shared/guard";
import { prepared } from "../shared/questions";

export const MODEL = "claude-opus-5-6";
const PRICE = { input: 4, output: 20, read: 0.2, write: 5 }; // USD per million tokens

export const SYSTEM = `You help a middle school student who is solving an equation line by line. Code has already found the first line that is wrong. You write one short question that gets the student to look at that step again and find the mistake themselves. Their teacher sees everything you write.

What makes a good question here:
- It is about the step between the line above and the wrong line, and nothing else.
- It points at the specific term, sign or side where things went wrong, so the student knows where to look.
- The student still has to do the thinking. Do not say what the line should be, what the answer is, or which operation to do.
- It asks about one thing, and it can be answered by looking at the two lines. Nothing abstract.
- It uses plain words a 12 year old knows, in a calm and matter-of-fact tone. No praise, no "oops", no greeting.

Rules that code will check:
- Exactly one question, ending in a question mark, 30 words at most. Shorter is better.
- Only use numbers that already appear in the student's work. Never compute a new one.
- Only write an equation if it is copied from the student's work.

If you already asked about this step, come at it from a different angle and be a little more specific.

Reply with the question only.`;

export type Work = { problem: string; lines: string[]; wrong: number; diagnosis: Diagnosis | null; asked: string[] };

export function workMessage(w: Work): string {
  const above = w.wrong === 0 ? w.problem : w.lines[w.wrong - 1];
  const d = w.diagnosis;
  const known = d && d.sure !== "unknown";
  return [
    `Problem: ${w.problem}`,
    ...w.lines.slice(0, w.wrong + 1).map((l, i) => `Line ${i + 1}: ${l}${i === w.wrong ? "   <- first wrong line" : ""}`),
    "",
    `The step to ask about: ${above}   to   ${w.lines[w.wrong]}`,
    known ? `What it looks like: ${KINDS[d.kind].label.toLowerCase()}${d.sure === "exact" ? "" : " (a guess, so check it against the lines)"}` : "The app could not name this mistake. Work it out from the lines.",
    ...(w.asked.length ? ["", "Already asked about this step:", ...w.asked.slice(-2).map((a) => `- ${a}`)] : []),
  ].join("\n");
}

export function costUsd(u: BetaMessage["usage"]): number {
  return ((u.input_tokens ?? 0) * PRICE.input + (u.output_tokens ?? 0) * PRICE.output + (u.cache_read_input_tokens ?? 0) * PRICE.read + (u.cache_creation_input_tokens ?? 0) * PRICE.write) / 1e6;
}

export type Asked = { text: string; source: "claude" | "written"; usd: number; rejected: { text: string; why: string[] }[] };

const TRIES = 2;

export async function askQuestion(client: Anthropic, w: Work): Promise<Asked> {
  const messages: BetaMessageParam[] = [{ role: "user", content: workMessage(w) }];
  const rejected: Asked["rejected"] = [];
  let usd = 0;
  for (let i = 0; i < TRIES; i++) {
    let r: BetaMessage;
    try {
      r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: SYSTEM,
        messages,
      });
    } catch (e) {
      if (!(e instanceof Anthropic.APIError)) throw e;
      console.error("claude call failed", e.status, e.message);
      if (e instanceof Anthropic.APIConnectionError) usd += 0.04; // it may still be billed, so count a full reply
      break;
    }
    usd += costUsd(r.usage);
    if (r.stop_reason !== "end_turn") break;
    const text = r.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    const why = questionProblems(text, w.problem, w.lines.slice(0, w.wrong + 1));
    if (!why.length) return { text, source: "claude", usd, rejected };
    rejected.push({ text, why });
    messages.push({ role: "assistant", content: r.content }, { role: "user", content: `That question can't be shown because it ${why.join("; ")}. Write a different one.` });
  }
  return { text: written(w), source: "written", usd, rejected };
}

export const written = (w: Work) => prepared(w.lines[w.wrong], w.diagnosis, w.asked.length);
