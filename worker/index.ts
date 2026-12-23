// The class server: students and a teacher share one list of events, stored in D1.
import Anthropic from "@anthropic-ai/sdk";
import { lineProblem } from "../shared/check";
import { fold, nextFor, questionDue, type Event, type Student } from "../shared/classroom";
import { PROBLEMS, problem } from "../shared/problems";
import { sampleEvents } from "../shared/sample";
import { askQuestion, written, type Asked } from "./question";

export interface Env {
  DB: D1Database;
  DAILY_BUDGET_USD: string;
  ANTHROPIC_API_KEY?: string;
}

const DAY = 86_400_000;
const LIMITS = { classes: 30, joins: 120, questions: 400 }; // per address per day
const MAX_STUDENTS = 40;
const MAX_EVENTS = 250; // per student, so one student can never use up the class
const RESERVE_USD = 0.15; // more than two full replies cost; held back first, then replaced by the real cost

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });

class Refused extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

type Who = { role: "teacher" } | { role: "student"; id: string };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      return await route(req, env);
    } catch (e) {
      if (e instanceof Refused) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  },
  async scheduled(_c: ScheduledController, env: Env) {
    const old = Date.now() - DAY;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM events WHERE class IN (SELECT code FROM classes WHERE created_at < ?)").bind(old),
      env.DB.prepare("DELETE FROM students WHERE class IN (SELECT code FROM classes WHERE created_at < ?)").bind(old),
      env.DB.prepare("DELETE FROM classes WHERE created_at < ?").bind(old),
      env.DB.prepare("DELETE FROM hits WHERE day < ?").bind(today()),
    ]);
  },
};

async function route(req: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (req.method === "GET" && pathname === "/api/health") return json({ ok: true, claude: !!env.ANTHROPIC_API_KEY });
  if (req.method === "POST" && pathname === "/api/class") return createClass(req, env);

  const m = /^\/api\/class\/([A-Z0-9]{6})\/(join|events|question)$/.exec(pathname);
  if (!m) throw new Refused(404, "Not found.");
  const [, code, action] = m;
  const room = await env.DB.prepare("SELECT teacher_hash, sample_at FROM classes WHERE code = ?").bind(code).first<Room>();
  if (!room) throw new Refused(404, "No class has that code. Classes are deleted after a day.");
  if (req.method === "POST" && action === "join") return join(req, env, code, room);

  const who = await identify(req, env, code, room);
  if (req.method === "GET" && action === "events") return view(env, code, room, who);
  if (req.method === "POST" && action === "events") return post(req, env, code, room, who);
  if (req.method === "POST" && action === "question") return question(req, env, code, room, who);
  throw new Refused(405, "Not allowed.");
}

type Room = { teacher_hash: string; sample_at: number | null };

async function createClass(req: Request, env: Env) {
  await limit(req, env, "classes");
  const { sample } = await body<{ sample?: boolean }>(req);
  const code = letters(6);
  const teacher = secret();
  const you = secret();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO classes (code, teacher_hash, sample_at, created_at) VALUES (?, ?, ?, ?)").bind(code, await sha(teacher), sample ? now : null, now),
    ...(sample ? [env.DB.prepare("INSERT INTO students (class, id, token_hash) VALUES (?, 'you', ?)").bind(code, await sha(you))] : []),
  ]);
  return json({ code, teacher, student: sample ? { id: "you", token: you } : null });
}

async function join(req: Request, env: Env, code: string, room: Room) {
  await limit(req, env, "joins");
  const name = clean((await body<{ name?: unknown }>(req)).name, 24);
  if (!name) throw new Refused(400, "Type a first name or nickname.");
  const n = await env.DB.prepare("SELECT count(*) AS n FROM students WHERE class = ?").bind(code).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_STUDENTS) throw new Refused(409, "This class is full.");
  const id = letters(8).toLowerCase();
  const token = secret();
  await env.DB.prepare("INSERT INTO students (class, id, token_hash) VALUES (?, ?, ?)").bind(code, id, await sha(token)).run();
  await save(env, code, { at: Date.now(), student: id, type: "join", name });
  return json({ id, token, events: visible(await load(env, code, room), { role: "student", id }) });
}

async function identify(req: Request, env: Env, code: string, room: Room): Promise<Who> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!token) throw new Refused(401, "Join the class first.");
  const hash = await sha(token);
  if (hash === room.teacher_hash) return { role: "teacher" };
  const s = await env.DB.prepare("SELECT id FROM students WHERE class = ? AND token_hash = ?").bind(code, hash).first<{ id: string }>();
  if (!s) throw new Refused(401, "Join the class first.");
  return { role: "student", id: s.id };
}

/** Sample students' future moves are left out until their time comes. */
async function load(env: Env, code: string, room: Room): Promise<Event[]> {
  const now = Date.now();
  const { results } = await env.DB.prepare("SELECT at, student, data FROM events WHERE class = ? ORDER BY seq").bind(code).all<{ at: number; student: string; data: string }>();
  const saved = results.map((r) => ({ at: r.at, student: r.student, ...JSON.parse(r.data) }) as Event);
  const sample = room.sample_at ? sampleEvents(room.sample_at).filter((e) => e.at <= now) : [];
  return [...sample, ...saved].sort((a, b) => a.at - b.at);
}

/** A student only ever receives their own events. */
const visible = (events: Event[], who: Who) => (who.role === "teacher" ? events : events.filter((e) => e.student === who.id));

async function view(env: Env, code: string, room: Room, who: Who) {
  return json({ events: visible(await load(env, code, room), who) });
}

async function save(env: Env, code: string, e: Event) {
  const { at, student, ...data } = e;
  await env.DB.prepare("INSERT INTO events (class, at, student, data) VALUES (?, ?, ?, ?)").bind(code, at, student, JSON.stringify(data)).run();
}

async function post(req: Request, env: Env, code: string, room: Room, who: Who) {
  const raw = await body<Record<string, unknown>>(req);
  const events = await load(env, code, room);
  const id = who.role === "student" ? who.id : String(raw.student ?? "");
  const s = fold(events).get(id);
  if (!s) throw new Refused(404, "No such student.");
  if (events.filter((x) => x.student === id).length > MAX_EVENTS) throw new Refused(409, "This student has reached the demo's limit for the day.");
  const e = { at: Date.now(), student: id, ...(who.role === "student" ? studentMove(raw, s) : teacherMove(raw)) } as Event;
  await save(env, code, e);
  return json({ events: visible([...events, e], who) });
}

function studentMove(raw: Record<string, unknown>, s: Student) {
  if (raw.type === "line") {
    const index = Number(raw.index);
    const text = clean(raw.text, 120);
    if (s.solved || !Number.isInteger(index) || index < 0 || index > s.lines.length) throw new Refused(409, "That line is out of date.");
    if (s.firstWrong !== null && index > s.firstWrong) throw new Refused(409, "Fix the marked line first.");
    const why = lineProblem(problem(s.problem).eq, s.lines.slice(0, index), text);
    if (why) throw new Refused(400, why);
    return { type: "line", index, text };
  }
  if (raw.type === "ask") {
    if (s.asked) throw new Refused(409, "Your teacher already knows.");
    return { type: "ask" };
  }
  if (raw.type === "next") {
    if (!s.solved || !nextFor(s)) throw new Refused(409, "Finish this problem first.");
    return { type: "next" };
  }
  throw new Refused(403, "Students can't do that.");
}

function teacherMove(raw: Record<string, unknown>) {
  if (raw.type === "assign" && PROBLEMS.some((p) => p.id === raw.problem)) return { type: "assign", problem: raw.problem };
  if (raw.type === "takeover") return { type: "takeover", on: raw.on === true };
  if (raw.type === "question") {
    const text = clean(raw.text, 240);
    if (!text) throw new Refused(400, "Type a question first.");
    return { type: "question", index: Math.max(0, Math.min(50, Math.trunc(Number(raw.index) || 0))), text, source: "teacher" };
  }
  throw new Refused(400, "Unknown action.");
}

async function question(req: Request, env: Env, code: string, room: Room, who: Who) {
  if (who.role !== "student") throw new Refused(403, "Only a student's own screen asks for a question.");
  const s = fold(await load(env, code, room)).get(who.id);
  if (!s || !questionDue(s)) throw new Refused(409, "No question is due.");
  const wrong = s.firstWrong!;
  const work = { problem: problem(s.problem).eq, lines: s.lines, wrong, diagnosis: s.diagnosis, // The teacher's own questions stay out, since they may use a student's name.
    asked: s.questions.filter((x) => x.index === wrong && x.source !== "teacher").map((x) => x.text) };

  let r: Asked = { text: written(work), source: "written", usd: 0, rejected: [] };
  let day: string | null = null;
  if (env.ANTHROPIC_API_KEY && (await under(req, env, "questions")) && (day = await reserve(env))) {
    try {
      r = await askQuestion(new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 20_000 }), work);
    } finally {
      await env.DB.prepare("UPDATE spend SET usd = usd + ? WHERE day = ?").bind(r.usd - RESERVE_USD, day).run();
    }
  }

  // The student or teacher may have moved on while Claude was writing.
  const events = await load(env, code, room);
  const now = fold(events).get(who.id)!;
  if (!questionDue(now) || now.problem !== s.problem || now.lines[wrong] !== s.lines[wrong]) return json({ events: visible(events, who) });
  const e: Event = { at: Date.now(), student: who.id, type: "question", index: wrong, text: r.text, source: r.source };
  await save(env, code, e);
  return json({ events: visible([...events, e], who) });
}

/** Takes the reserve out of today's budget in one statement, so parallel requests can't overshoot it. */
async function reserve(env: Env) {
  const day = today();
  await env.DB.prepare("INSERT OR IGNORE INTO spend (day, usd) VALUES (?, 0)").bind(day).run();
  const r = await env.DB.prepare("UPDATE spend SET usd = usd + ? WHERE day = ? AND usd + ? <= ?").bind(RESERVE_USD, day, RESERVE_USD, Number(env.DAILY_BUDGET_USD) || 0).run();
  return r.meta.changes === 1 ? day : null;
}

async function limit(req: Request, env: Env, what: keyof typeof LIMITS) {
  if (!(await under(req, env, what))) throw new Refused(429, "You have reached today's limit for this demo. Please try again tomorrow.");
}

/** Counts one use for this address today and says whether it is within the limit. A whole school can share one address. */
async function under(req: Request, env: Env, what: keyof typeof LIMITS) {
  // Addresses are stored hashed and cleared the next day.
  const key = `${what}:${(await sha(req.headers.get("cf-connecting-ip") ?? "local")).slice(0, 16)}`;
  const row = await env.DB.prepare("INSERT INTO hits (key, day, n) VALUES (?, ?, 1) ON CONFLICT(key, day) DO UPDATE SET n = n + 1 RETURNING n").bind(key, today()).first<{ n: number }>();
  return (row?.n ?? 1) <= LIMITS[what];
}

async function body<T>(req: Request): Promise<T> {
  const text = await req.text();
  if (text.length > 4000) throw new Refused(413, "That is too long.");
  try {
    const v = JSON.parse(text || "{}");
    if (v && typeof v === "object") return v as T;
  } catch { /* handled below */ }
  throw new Refused(400, "That request can't be read.");
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");
const today = () => new Date().toISOString().slice(0, 10);
const secret = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Codes skip letters and digits that look alike. */
const letters = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => "ABCDEFGHJKMNPQRSTVWXYZ23456789"[b % 30]).join("");
async function sha(s: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
