import { useEffect, useState, type FormEvent } from "react";
import { classMistakes, nextFor, status, type Status, type Student } from "../shared/classroom";
import { KINDS } from "../shared/diagnose";
import { PROBLEMS, SKILL_LABEL, problem, type Skill } from "../shared/problems";
import type { Move } from "./room";

const ORDER: Record<Status, number> = { stuck: 0, mistake: 1, working: 2, solved: 3 };
const BY = { claude: "Claude", written: "Prepared question", teacher: "Teacher" } as const;

function headline(s: Student): string {
  const st = status(s);
  if (st === "solved") return "Solved";
  if (s.diagnosis) return `Line ${s.firstWrong! + 1}: ${s.diagnosis.sure === "likely" ? "possibly " : ""}${KINDS[s.diagnosis.kind].label.toLowerCase()}`;
  if (s.asked) return "Asked for you";
  return s.lines.length ? `${s.lines.length} ${s.lines.length === 1 ? "line holds" : "lines hold"} so far` : "Just started";
}

export function TeacherPane({ students, me, send, busy, error }: { students: Student[]; me: string | null; send: (m: Move) => Promise<boolean>; busy: boolean; error: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...students].sort((a, b) => ORDER[status(a)] - ORDER[status(b)]);
  const picked = students.find((s) => s.id === open) ?? students.find((s) => s.id === me) ?? sorted[0];
  const mistakes = classMistakes(students);
  const count = (st: Status) => students.filter((s) => status(s) === st).length;

  if (!students.length) return <p className="note">No one has joined yet. Share the class code and students will show up here.</p>;
  return (
    <div className="teacher">
      <p className="tally"><b>{count("stuck")}</b> stuck <b>{count("mistake")}</b> fixing a line <b>{count("working")}</b> working <b>{count("solved")}</b> solved</p>
      {mistakes.length > 0 && (
        <ul className="mistakes" aria-label="Mistakes on screen right now">
          {mistakes.slice(0, 3).map((m) => <li key={m.kind}><b>{m.students.length}</b> {m.label}</li>)}
        </ul>
      )}
      <ul className="roster">
        {sorted.map((s) => (
          <li key={s.id}>
            <button aria-pressed={s.id === picked?.id} onClick={() => setOpen(s.id)}>
              <span className="who">{s.name}{status(s) === "stuck" && <em>Stuck</em>}</span>
              <span className="track" aria-label={`${s.track.filter((t) => t === "right").length} lines right, ${s.track.filter((t) => t === "wrong").length} wrong`}>
                {s.track.slice(-10).map((t, i) => <i key={i} className={t} />)}
              </span>
              <span className="what">{headline(s)}</span>
            </button>
          </li>
        ))}
      </ul>
      {picked && <Detail key={picked.id} s={picked} send={send} busy={busy} />}
      {error && <p className="note error" role="alert">{error}</p>}
    </div>
  );
}

function Detail({ s, send, busy }: { s: Student; send: (m: Move) => Promise<boolean>; busy: boolean }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const next = nextFor(s);
  const at = s.firstWrong ?? s.lines.length;
  useEffect(() => { if (sent) { const t = setTimeout(() => setSent(false), 3000); return () => clearTimeout(t); } }, [sent]);

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (text.trim() && (await send({ type: "question", student: s.id, index: at, text: text.trim() }))) { setText(""); setSent(true); }
  }
  return (
    <section className="detail" aria-label={`${s.name}'s work`}>
      <h3>{s.name}</h3>
      <div className="split">
        <ol className="work small">
          <li className="given"><span className="eq">{problem(s.problem).eq}</span></li>
          {s.lines.map((l, i) => <li key={i} className={i === s.firstWrong ? "wrong" : "right"}><span className="eq">{l}</span></li>)}
        </ol>
        <div className="said">
          {s.questions.length === 0 && <p className="note">No questions asked yet.</p>}
          {s.questions.slice(-3).map((x) => <p key={x.at}><b>{BY[x.source]}, line {x.index + 1}:</b> {x.text}</p>)}
        </div>
      </div>
      {!s.solved && (
        <form onSubmit={ask}>
          <label htmlFor="own">Ask {s.name === "You" ? "this student" : s.name} yourself</label>
          <div className="entry">
            <input id="own" value={text} onChange={(e) => setText(e.target.value)} maxLength={240} autoComplete="off" />
            <button disabled={busy || !text.trim()}>{sent ? "Sent" : "Send"}</button>
          </div>
        </form>
      )}
      <div className="controls">
        <label>Next problem
          <select value={next?.problem ?? ""} disabled={busy} onChange={(e) => void send({ type: "assign", student: s.id, problem: e.target.value })}>
            {(Object.keys(SKILL_LABEL) as Skill[]).map((k) => (
              <optgroup key={k} label={SKILL_LABEL[k]}>{PROBLEMS.filter((p) => p.skill === k).map((p) => <option key={p.id} value={p.id}>{p.eq}</option>)}</optgroup>
            ))}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={s.takeover} disabled={busy} onChange={(e) => void send({ type: "takeover", student: s.id, on: e.target.checked })} /> Only I ask this student questions</label>
      </div>
      {next && <p className="note">{next.reason}.</p>}
    </section>
  );
}
