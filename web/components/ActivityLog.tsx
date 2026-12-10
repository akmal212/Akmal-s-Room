"use client";
import { activityLog, clearActivity } from "@/lib/activity";
import { notify } from "@/lib/store";

const when = (at: number) => {
  const d = new Date(at);
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${time}`;
};

export default function ActivityLog() {
  const entries = activityLog().slice(0, 8);
  return (
    <section className="card">
      <div className="row sp">
        <h2>Recent activity</h2>
        {entries.length > 0 && <button type="button" className="btn s" onClick={() => { clearActivity(); notify(); }}>Clear</button>}
      </div>
      {entries.length ? (
        <ul className="log">
          {entries.map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <time className="mono mute">{when(e.at)}</time>
              <span className="grow">{e.text}</span>
              {e.source && <span className="tag m">{e.source}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="sm mute">No activity yet. Changes show up here while this page is open.</div>
      )}
    </section>
  );
}
