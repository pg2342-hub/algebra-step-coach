import { useEffect, useRef, useState, type FormEvent } from "react";
import { lineProblem } from "../shared/check";
import { nextFor, STUCK_AFTER, type Student } from "../shared/classroom";
import { problem } from "../shared/problems";
import type { Move } from "./room";

const WHO = { claude: "Claude asks", written: "Question", teacher: "Your teacher asks" } as const;

export function StudentPane({ s, send, waiting, busy, error: failed }: { s: Student; send: (m: Move) => Promise<boolean>; waiting: boolean; busy: boolean; error: string | null }) {
  const wrong = s.firstWrong;
  const index = wrong ?? s.lines.length;
  const [text, setText] = useState(wrong !== null ? s.lines[wrong] : "");
  const [unread, setUnread] = useState<string | null>(null);
  const error = unread ?? failed;
  const input = useRef<HTMLInputElement>(null);
  const typed = useRef(false);

  // A new step starts empty; fixing a line starts from what the student wrote.
  useEffect(() => {
    setText(wrong !== null ? s.lines[wrong] : "");
    if (typed.current) input.current?.focus({ preventScroll: true });
  }, [s.problem, index, wrong]);

  const p = problem(s.problem);
  const questions = s.questions.filter((x) => x.index === index);
  const question = questions.at(-1);
  const next = s.solved ? nextFor(s) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    typed.current = true;
    const why = lineProblem(p.eq, s.lines.slice(0, index), text);
    setUnread(why);
    if (!why) await send({ type: "line", index, text: text.trim() });
  }

  return (
    <div className="student">
      <p className="solve">Solve for {p.eq.match(/[a-z]/)![0]}</p>
      <p className="eq">{p.eq}</p>
      <ol className="work" aria-label="Your work">
        {s.lines.map((l, i) => (
          <li key={i} className={i === wrong ? "wrong" : "right"}>
            <span className="eq">{l}</span>
            <span className="mark">{i === wrong ? "Look again" : i === s.lines.length - 1 && s.solved ? "Solved" : "Holds"}</span>
          </li>
        ))}
      </ol>

      <div aria-live="polite">
        <p className="hear">{s.solved ? "Solved." : wrong !== null ? `Line ${wrong + 1} needs another look.` : s.lines.length ? `Line ${s.lines.length} holds.` : ""}</p>
        {waiting && <p className="ask waiting">Reading your line</p>}
        {!waiting && question && !s.solved && (
          <div className="ask"><b>{WHO[question.source]}</b><p>{question.text}</p></div>
        )}
        {!waiting && !question && wrong !== null && s.takeover && <p className="ask waiting">Your teacher is looking at this line</p>}
      </div>

      {s.solved ? (
        <div className="next">
          {next ? (
            <>
              <p>Next: <span className="eq">{problem(next.problem).eq}</span></p>
              <p className="why">{next.reason}</p>
              <button className="primary" autoFocus={typed.current} disabled={busy} onClick={() => { typed.current = true; void send({ type: "next" }); }}>Start it</button>
            </>
          ) : <p>You have finished every problem.</p>}
        </div>
      ) : (
        <form onSubmit={submit}>
          <label htmlFor="line">{wrong !== null ? `Fix line ${wrong + 1}` : `Line ${index + 1}`}</label>
          <div className="entry">
            <input id="line" ref={input} value={text} onChange={(e) => { setText(e.target.value); setUnread(null); }} maxLength={120} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby="line-note" aria-invalid={!!error} />
            <button className="primary" disabled={busy || !text.trim()}>Check line</button>
          </div>
          <p id="line-note" className={error ? "note error" : "note"} role={error ? "alert" : undefined}>
            {error ?? (p.skill === "special" ? "One step per line. If nothing works, type \"no solution\". If everything works, type \"all numbers\"." : "One step per line, like 2x = 8. Use / for fractions.")}
          </p>
          {s.asked || s.misses >= STUCK_AFTER ? <p className="note">Your teacher can see you are stuck.</p> : <button type="button" className="quiet" disabled={busy} onClick={() => void send({ type: "ask" })}>Ask my teacher</button>}
        </form>
      )}
    </div>
  );
}
