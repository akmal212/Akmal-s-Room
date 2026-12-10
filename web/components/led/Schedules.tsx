"use client";
import { useState, type ReactNode } from "react";
import { Swatches } from "./shared";
import Icon from "@/components/Icon";
import { Field, Segmented, Sheet, Slider, Switch } from "@/components/ui";
import { EFFECTS, saveSchedules, schedulesOf, schedulesReady, type LedAction, type LedSchedule } from "@/lib/devices/lamp";
import { publish } from "@/lib/mqtt";
import { toast } from "@/lib/toast";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
const bit = (i: number) => 1 << ((i + 1) % 7); // UI Senin dulu, ESP32 bit0 = Minggu
const dayLabel = (d: number) => (d === 127 ? "Every day" : d === 62 ? "Mon to Fri" : d === 65 ? "Sat and Sun" : DAYS.filter((_, i) => d & bit(i)).join(", ") || "No days");

export default function LedSchedules({ id, online }: { id: string; online: boolean }) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  if (!schedulesReady(id))
    return (
      <>
        <div className="note">The schedule list hasn’t arrived from the ESP32 yet. Editing is locked so saved schedules aren’t overwritten.</div>
        <button type="button" className="btn b w" disabled={!online} onClick={() => { publish(id, "cmd", "/sync"); toast("Requesting schedules from the ESP32…"); }}>Request again from ESP32</button>
      </>
    );

  const list = schedulesOf(id);
  return (
    <>
      {list.map((s, i) => (
        <div key={i} className={`sched${s.en ? "" : " dim"}`}>
          <div className="row sp">
            <button type="button" className="time" style={{ border: 0, background: "none", padding: 0, textAlign: "left" }} aria-label={`Edit schedule ${s.t}`} onClick={() => setEditing(i)}>{s.t}</button>
            <Switch on={!!s.en} label={`Schedule ${s.t}`} disabled={!online} onChange={(on) => saveSchedules(id, list.map((x, j) => (j === i ? { ...x, en: on ? 1 : 0 } : x)))} />
          </div>
          <div className="row sp">
            <div className="row" style={{ gap: 4 }}>
              {LETTERS.map((letter, d) => <span key={d} className={`dchip${s.d & bit(d) ? " on" : ""}`}>{letter}</span>)}
            </div>
            <span className="sm mute">{dayLabel(s.d)}</span>
          </div>
          <div className="row" style={{ gap: 8, fontSize: 13.5, flexWrap: "wrap" }}>
            {s.p && <b>{s.p === "ON" ? "On" : "Off"}</b>}
            {s.c && <span className="sw16" style={{ background: s.c }} />}
            <span className="mute">{[s.b != null && `${s.b}%`, s.fx && (EFFECTS[s.fx] ?? s.fx), s.sp != null && `speed ${s.sp}`].filter(Boolean).join(" · ")}</span>
          </div>
        </div>
      ))}
      {!list.length && <div className="empty">No schedules yet.</div>}
      <button type="button" className="btn p w" style={{ height: 50, fontSize: 15 }} disabled={!online || list.length >= 8} onClick={() => setEditing("new")}>
        <Icon name="plus" size={20} stroke={2.6} />Add schedule <span style={{ opacity: 0.75 }}>({list.length} of 8)</span>
      </button>
      {editing !== null && <Editor id={id} index={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Editor({ id, index, onClose }: { id: string; index: number | null; onClose: () => void }) {
  const [old] = useState<Partial<LedSchedule>>(() => (index === null ? { p: "ON" } : (schedulesOf(id)[index] ?? {})));
  const [time, setTime] = useState(old.t ?? "06:00");
  const [days, setDays] = useState(old.d ?? 127);
  const [use, setUse] = useState({ p: old.p != null, c: old.c != null, b: old.b != null, fx: old.fx != null, sp: old.sp != null });
  const [v, setV] = useState({ p: old.p ?? "ON", c: old.c ?? "#FFAA33", b: old.b ?? 50, fx: old.fx ?? "solid", sp: old.sp ?? 50 });

  const action = (): LedAction => ({ ...(use.p && { power: v.p }), ...(use.c && { color: v.c }), ...(use.b && { brightness: v.b }), ...(use.fx && { effect: v.fx }), ...(use.sp && { speed: v.sp }) });
  const empty = () => !Object.values(use).some(Boolean);

  const test = () => {
    if (empty()) return toast("Pick at least one action");
    publish(id, "led/set", action());
    toast("Action running now");
  };
  const save = (close: () => void) => {
    if (empty()) return toast("Pick at least one action");
    if (!days) return toast("Pick at least one day");
    if (!/^\d\d:\d\d$/.test(time)) return toast("Time is empty");
    const item: LedSchedule = { en: old.en ?? 1, d: days, t: time, ...(use.p && { p: v.p }), ...(use.c && { c: v.c }), ...(use.b && { b: v.b }), ...(use.fx && { fx: v.fx }), ...(use.sp && { sp: v.sp }) };
    const list = schedulesOf(id);
    saveSchedules(id, index === null ? [...list, item] : list.map((x, i) => (i === index ? item : x)));
    toast("Schedule sent to the ESP32");
    close();
  };
  const remove = (close: () => void) => {
    saveSchedules(id, schedulesOf(id).filter((_, i) => i !== index));
    toast("Schedule deleted");
    close();
  };

  const row = (key: keyof typeof use, label: string, body: ReactNode) => (
    <div className="tg">
      <div className="row sp">
        <b>{label}</b>
        <span className="row" style={{ gap: 8 }}>
          <span className="sm mute">{use[key] ? "Changed" : "Unchanged"}</span>
          <Switch on={use[key]} label={`Change ${label.toLowerCase()}`} onChange={(on) => setUse({ ...use, [key]: on })} />
        </span>
      </div>
      {use[key] && body}
    </div>
  );

  return (
    <Sheet title={index === null ? "New schedule" : "Edit schedule"} onClose={onClose}>
      {(close) => (
        <>
          <Field label="Time (WIB)"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          <div className="days" role="group" aria-label="Days">
            {DAYS.map((name, i) => (
              <button key={name} type="button" aria-pressed={!!(days & bit(i))} onClick={() => setDays(days ^ bit(i))}>{name}</button>
            ))}
          </div>
          {row("p", "Power", <Segmented green value={v.p} options={[["ON", "On"], ["OFF", "Off"]]} onChange={(p) => setV({ ...v, p })} />)}
          {row("c", "Color", <Swatches value={v.c} onPick={(c) => setV({ ...v, c })} onCustom={(c) => setV({ ...v, c })} />)}
          {row("b", "Brightness", <div className="row"><div className="grow"><Slider label="Schedule brightness" value={v.b} onSlide={(b) => setV((x) => ({ ...x, b }))} /></div><b style={{ width: 42, textAlign: "right" }}>{v.b}%</b></div>)}
          {row("fx", "Effect", <div className="row w">{Object.entries(EFFECTS).map(([k, name]) => <button key={k} type="button" className="fx" aria-pressed={v.fx === k} onClick={() => setV({ ...v, fx: k })}>{name}</button>)}</div>)}
          {row("sp", "Speed", <div className="row"><div className="grow"><Slider label="Schedule speed" min={1} color="var(--pink)" value={v.sp} onSlide={(sp) => setV((x) => ({ ...x, sp }))} /></div><b style={{ width: 42, textAlign: "right" }}>{v.sp}</b></div>)}
          <div className="grid2" style={{ gap: 10 }}>
            <button type="button" className="btn b" style={{ height: 48 }} onClick={test}>Test now</button>
            <button type="button" className="btn p" style={{ height: 48 }} onClick={() => save(close)}>Save schedule</button>
          </div>
          {index !== null && <button type="button" className="btn d w" onClick={() => remove(close)}>Delete schedule</button>}
        </>
      )}
    </Sheet>
  );
}
