// Where a class lives: on the class server when it answers, otherwise inside this page. Both give the screens the same events.
import { fold, nextFor, questionDue, type Event } from "../shared/classroom";
import { prepared } from "../shared/questions";
import { sampleEvents } from "../shared/sample";

export type Move =
  | { type: "line"; index: number; text: string }
  | { type: "ask" }
  | { type: "next" }
  | { type: "assign"; student: string; problem: string }
  | { type: "takeover"; student: string; on: boolean }
  | { type: "question"; student: string; index: number; text: string };

export interface Room {
  /** Set when other devices can join. */
  code: string | null;
  teacherKey: string | null;
  me: string | null;
  load(): Promise<Event[]>;
  send(m: Move): Promise<Event[]>;
  question(): Promise<Event[]>;
}

const API: string = import.meta.env.VITE_API ?? "https://algebra-step-coach.pg2342.workers.dev";

export class RoomError extends Error {}

async function call(path: string, token: string | null, payload?: unknown, ms = 30_000) {
  let r: Response;
  try {
    r = await fetch(API + path, {
      method: payload === undefined ? "GET" : "POST",
      headers: { ...(payload === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: AbortSignal.timeout(ms),
    });
  } catch {
    throw new RoomError("Can't reach the class right now. Check your connection.");
  }
  const data = (await r.json().catch(() => ({}))) as { error?: string } & Record<string, any>;
  if (!r.ok) throw new RoomError(data.error ?? "Something went wrong. Please try again.");
  return data;
}

function remote(code: string, teacherKey: string | null, student: { id: string; token: string } | null): Room {
  const path = `/api/class/${code}`;
  const reader = teacherKey ?? student!.token;
  // On the demo page one visitor is both people. The teacher key reads the whole class, so keep using it after a student's move.
  const full = async (d: Record<string, any>) => (teacherKey && student ? (await call(`${path}/events`, reader)).events : d.events);
  return {
    code, teacherKey, me: student?.id ?? null,
    load: async () => (await call(`${path}/events`, reader)).events,
    send: async (m) => full(await call(`${path}/events`, "student" in m ? teacherKey : student!.token, m)),
    question: async () => full(await call(`${path}/question`, student!.token, {})),
  };
}

/** Everything in this page: same rules, with questions written ahead of time. */
export function local(): Room {
  let events = sampleEvents(Date.now());
  const now = () => events.filter((e) => e.at <= Date.now()).sort((a, b) => a.at - b.at);
  const me = "you";
  const add = (e: object) => { events = [...events, { at: Date.now(), student: me, ...e } as Event]; return now(); };
  return {
    code: null, teacherKey: null, me,
    load: async () => now(),
    send: async (m) => {
      const s = fold(now()).get(me)!;
      if (m.type === "next" && !nextFor(s)) throw new RoomError("You have finished every problem.");
      return add(m.type === "question" ? { ...m, source: "teacher" } : m);
    },
    question: async () => {
      await new Promise((r) => setTimeout(r, 700));
      const s = fold(now()).get(me)!;
      if (!questionDue(s)) return now();
      const asked = s.questions.filter((x) => x.index === s.firstWrong).length;
      return add({ type: "question", index: s.firstWrong, text: prepared(s.lines[s.firstWrong!], s.diagnosis, asked), source: "written" });
    },
  };
}

export async function demoRoom(): Promise<Room> {
  try {
    const d = await call("/api/class", null, { sample: true }, 5000);
    return remote(d.code, d.teacher, d.student);
  } catch {
    return local();
  }
}

export const teacherRoom = (code: string, key: string) => remote(code, key, null);

export async function joinRoom(code: string, name: string): Promise<Room> {
  const d = await call(`/api/class/${code}/join`, null, { name });
  sessionStorage.setItem(`class-${code}`, JSON.stringify({ id: d.id, token: d.token }));
  return remote(code, null, { id: d.id, token: d.token });
}
export function savedRoom(code: string): Room | null {
  const s = sessionStorage.getItem(`class-${code}`);
  return s ? remote(code, null, JSON.parse(s)) : null;
}
