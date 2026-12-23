import { StrictMode, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { fold, questionDue, type Event } from "../shared/classroom";
import { demoRoom, joinRoom, RoomError, savedRoom, teacherRoom, type Move, type Room } from "./room";
import { StudentPane } from "./Student";
import { TeacherPane } from "./Teacher";

const POLL_MS = 2000;

function useRoom(room: Room) {
  const [events, setEvents] = useState<Event[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<{ by: "student" | "teacher"; text: string } | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const turn = useRef({ started: 0, shown: 0 });

  // A slow poll must not overwrite the result of a move made after it started.
  const refresh = useCallback(async () => {
    const mine = ++turn.current.started;
    try {
      const next = await room.load();
      if (mine > turn.current.shown) { turn.current.shown = mine; setEvents(next); }
      setOffline(null);
    } catch (e) { setOffline((e as Error).message); }
  }, [room]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => { if (!document.hidden) void refresh(); }, room.code ? POLL_MS : 1000);
    return () => clearInterval(t);
  }, [refresh, room]);

  const send = useCallback(async (m: Move) => {
    setBusy(true);
    setError(null);
    try {
      const next = await room.send(m);
      turn.current.shown = ++turn.current.started;
      setEvents(next);
      return true;
    } catch (e) {
      if (!(e instanceof RoomError)) throw e;
      setError({ by: "student" in m ? "teacher" : "student", text: e.message });
      return false;
    } finally { setBusy(false); }
  }, [room]);

  const students = useMemo(() => fold(events ?? []), [events]);
  const mine = room.me ? students.get(room.me) : undefined;

  // Each wrong try gets one question. The key stops a second request while the first is on its way.
  const due = mine && questionDue(mine) ? `${mine.problem}/${mine.track.length}` : null;
  const requested = useRef<string | null>(null);
  useEffect(() => {
    if (!due || requested.current === due) return;
    requested.current = due;
    setWaiting(true);
    room.question()
      .then((next) => { turn.current.shown = ++turn.current.started; setEvents(next); })
      .catch((e) => {
        if (!(e instanceof RoomError)) throw e;
        // Try once more in a moment, so a dropped connection doesn't leave the student with nothing.
        setTimeout(() => { if (requested.current === due) requested.current = null; }, 4000);
      })
      .finally(() => setWaiting(false));
  }, [due, room]);

  return { students, mine, send, busy, waiting: waiting && !!due, studentError: error?.by === "student" ? error.text : null, teacherError: error?.by === "teacher" ? error.text : null, offline, ready: events !== null };
}

function Demo({ room }: { room: Room }) {
  const r = useRoom(room);
  if (!r.ready) return <div className="desk loading" />;
  const base = location.href.split("#")[0];
  return (
    <>
      <div className="desk">
        <section className="pane" aria-labelledby="ps"><h2 id="ps">Student</h2>{r.mine && <StudentPane s={r.mine} send={r.send} waiting={r.waiting} busy={r.busy} error={r.studentError} />}</section>
        <section className="pane" aria-labelledby="pt"><h2 id="pt">Teacher</h2><TeacherPane students={[...r.students.values()]} me={room.me} send={r.send} busy={r.busy} error={r.teacherError} /></section>
      </div>
      {r.offline && <p className="note error" role="alert">{r.offline}</p>}
      {room.code ? (
        <p className="share">Use two devices: <a href={`${base}#/learn/${room.code}`} target="_blank" rel="noreferrer">join as a student</a> with code <b>{room.code}</b>, or <a href={`${base}#/teach/${room.code}/${room.teacherKey}`} target="_blank" rel="noreferrer">open the teacher screen</a> on its own.</p>
      ) : (
        <p className="share">The class server is not available right now, so this class runs inside your browser with prepared questions.</p>
      )}
    </>
  );
}

function Learn({ code }: { code: string }) {
  const [room, setRoom] = useState<Room | null>(() => savedRoom(code));
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  async function join(e: FormEvent) {
    e.preventDefault();
    setJoining(true);
    try { setRoom(await joinRoom(code, name)); } catch (x) { setError((x as Error).message); } finally { setJoining(false); }
  }
  if (room) return <LearnRoom room={room} leave={() => { sessionStorage.removeItem(`class-${code}`); setRoom(null); }} />;
  return (
    <form className="pane solo" onSubmit={join}>
      <h1>Join class {code}</h1>
      <label htmlFor="name">First name or nickname</label>
      <div className="entry"><input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" /><button className="primary" disabled={joining || !name.trim()}>Join</button></div>
      <p className={error ? "note error" : "note"} role={error ? "alert" : undefined}>{error ?? "Only the teacher screen shows your name. The class is deleted after a day."}</p>
    </form>
  );
}
function LearnRoom({ room, leave }: { room: Room; leave: () => void }) {
  const r = useRoom(room);
  return <section className="pane solo">{r.mine && <StudentPane s={r.mine} send={r.send} waiting={r.waiting} busy={r.busy} error={r.studentError} />}{r.offline && <><p className="note error" role="alert">{r.offline}</p><button className="quiet" onClick={leave}>Join again</button></>}</section>;
}
function Teach({ code, keyed }: { code: string; keyed: string }) {
  const room = useMemo(() => teacherRoom(code, keyed), [code, keyed]);
  const r = useRoom(room);
  return <section className="pane solo wide"><h1>Class {code}</h1><TeacherPane students={[...r.students.values()]} me={null} send={r.send} busy={r.busy} error={r.teacherError ?? r.offline} /></section>;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  const [room, setRoom] = useState<Room | null>(null);
  useEffect(() => { const f = () => setHash(location.hash); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const learn = /^#\/learn\/([A-Z0-9]{6})$/i.exec(hash);
  const teach = /^#\/teach\/([A-Z0-9]{6})\/([a-f0-9]{32})$/i.exec(hash);
  const alone = !!(learn || teach);
  useEffect(() => { document.body.classList.toggle("alone", alone); }, [alone]);
  useEffect(() => {
    if (alone || room) return;
    let off = false;
    void demoRoom().then((r) => { if (!off) setRoom(r); });
    return () => { off = true; };
  }, [alone, room]);
  if (learn) return <Learn code={learn[1].toUpperCase()} />;
  if (teach) return <Teach code={teach[1].toUpperCase()} keyed={teach[2]} />;
  return room ? <Demo room={room} /> : <div className="desk loading" />;
}

createRoot(document.getElementById("app")!).render(<StrictMode><App /></StrictMode>);
