// Walks one class through the server: join, a wrong line, the question, the fix, and who may see and do what.
import assert from "node:assert/strict";
const base = process.argv[2] ?? "http://localhost:8787";
const call = async (path, token, payload) => {
  const r = await fetch(base + path, { method: payload === undefined ? "GET" : "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: payload && JSON.stringify(payload) });
  return { status: r.status, ...(await r.json()) };
};
const { code, teacher, student } = await call("/api/class", null, { sample: true });
const at = `/api/class/${code}`;
const ana = await call(`${at}/join`, null, { name: "Ana" });
const ben = await call(`${at}/join`, null, { name: "  Ben\u0007 " });

const wrong = await call(`${at}/events`, ana.token, { type: "line", index: 0, text: "2x = 22" });
assert.equal(wrong.status, 200);
const asked = await call(`${at}/question`, ana.token, {});
const q = asked.events.findLast((e) => e.type === "question");
assert.ok(q?.text.endsWith("?"), "a question came back");
assert.equal((await call(`${at}/question`, ana.token, {})).status, 409, "one question per wrong try");
assert.equal((await call(`${at}/events`, ana.token, { type: "line", index: 1, text: "x = 4" })).status, 409, "can't skip past a wrong line");
assert.equal((await call(`${at}/events`, ana.token, { type: "line", index: 0, text: "2x =" })).status, 400);
assert.equal((await call(`${at}/events`, ana.token, { type: "next" })).status, 409, "can't skip a problem");
assert.equal((await call(`${at}/events`, ana.token, { type: "assign", student: ana.id, problem: "os1" })).status, 403, "students can't act as the teacher");
assert.equal((await call(`${at}/question`, teacher, {})).status, 403);

const bens = await call(`${at}/events`, ben.token);
assert.ok(bens.events.every((e) => e.student === ben.id), "a student sees only their own work");
assert.equal(bens.events[0].name, "Ben");
assert.equal((await call(`${at}/events`, null)).status, 401);
assert.equal((await call(`${at}/events`, "nope")).status, 401);
assert.equal((await call(`/api/class/ZZZZZZ/events`, teacher)).status, 404);

const all = await call(`${at}/events`, teacher);
assert.ok(new Set(all.events.map((e) => e.student)).size >= 10, "the teacher sees the whole class");
assert.ok(all.events.every((e) => e.at <= Date.now() + 5000), "sample students' future moves stay hidden");
assert.equal((await call(`${at}/events`, teacher, { type: "assign", student: ana.id, problem: "made-up" })).status, 400);
assert.equal((await call(`${at}/events`, teacher, { type: "assign", student: ana.id, problem: "fr2" })).status, 200);
await call(`${at}/events`, ana.token, { type: "line", index: 0, text: "2x = 8" });
await call(`${at}/events`, ana.token, { type: "line", index: 1, text: "x = 4" });
assert.equal((await call(`${at}/events`, ana.token, { type: "next" })).status, 200);
await call(`${at}/events`, teacher, { type: "takeover", student: ana.id, on: true });
await call(`${at}/events`, ana.token, { type: "line", index: 0, text: "x + 3 = 16" });
assert.equal((await call(`${at}/question`, ana.token, {})).status, 409, "Claude stays quiet once the teacher takes over");
assert.ok(student.token);
console.log(`ok: ${base} (question from ${q.source}: ${q.text})`);
