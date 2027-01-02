"use client";
import { useEffect, useState } from "react";
import { Confirm, Field, Segmented, Switch } from "./ui";
import type { PrintServer, PrintSettings, Schedule, ScheduleMode } from "@/lib/print-settings";
import { toast } from "@/lib/toast";

const MODES = [["off", "Off"], ["interval", "Every"], ["weekly", "Weekly"], ["monthly", "Monthly"]] as const;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DATES = Array.from({ length: 31 }, (_, i) => i + 1);

type Data = { settings: PrintSettings; server: PrintServer | null; error: string };

async function request(init?: RequestInit) {
  const response = await fetch("/api/print/settings", { cache: "no-store", ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
const message = (e: unknown) => (e instanceof Error && e.message) || "Something went wrong";
const toggle = (list: number[], value: number) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value].sort((a, b) => a - b));

/** Hijau: semua bisa. Kuning: hanya PDF dan foto. Merah: tidak bisa mencetak. */
function statusOf(data: Data): [string, string, string] {
  const s = data.server;
  if (!s) return ["Offline", "r", data.error];
  if (!s.ready) return ["Not ready", "r", s.problem];
  if (!s.office) return ["PDF only", "a", "LibreOffice not found: Word and Excel files can’t be converted."];
  return ["Ready", "g", `Node-RED, SumatraPDF, LibreOffice and “${s.printer}” are all fine.`];
}

export default function PrinterSettings() {
  const [data, setData] = useState<Data | null>(null);
  const [settings, setSettings] = useState<PrintSettings | null>(null);
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [minutes, setMinutes] = useState("");
  const [hours, setHours] = useState("");
  const [every, setEvery] = useState("");
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    request().then(
      (next: Data) => {
        if (!active) return;
        setData(next);
        setSettings(next.settings);
        setMinutes(String(next.settings.linkMinutes));
        setHours(String(next.settings.sessionHours));
        setSchedule(next.server?.schedule ?? null);
        setEvery(String(next.server?.schedule.everyDays ?? 3));
        setFailed("");
      },
      (e) => active && setFailed(message(e)),
    );
    return () => { active = false; };
  }, [reload]);

  if (!data || !settings) {
    return (
      <section className="card">
        <h2>Printer settings</h2>
        <div className="sm mute">{failed || "Loading…"}</div>
        {failed && <button type="button" className="btn" onClick={() => setReload(reload + 1)}>Try again</button>}
      </section>
    );
  }

  const [label, tone, detail] = statusOf(data);
  const edit = (patch: Partial<Schedule>) => setSchedule((s) => (s ? { ...s, ...patch } : s));

  const save = async () => {
    const next = { ...settings, linkMinutes: Number(minutes), sessionHours: Number(hours) };
    const plan = schedule && { ...schedule, everyDays: Number(every) };
    if (!(Number.isInteger(next.linkMinutes) && next.linkMinutes >= 1 && next.linkMinutes <= 60)) return toast("Link: 1 to 60 minutes");
    if (!(Number.isInteger(next.sessionHours) && next.sessionHours >= 1 && next.sessionHours <= 72)) return toast("Stay signed in: 1 to 72 hours");
    if (plan) {
      if (!(Number.isInteger(plan.everyDays) && plan.everyDays >= 1 && plan.everyDays <= 30)) return toast("Every 1 to 30 days");
      if (plan.mode === "weekly" && !plan.days.length) return toast("Pick at least one day");
      if (plan.mode === "monthly" && !plan.dates.length) return toast("Pick at least one date");
      if (!plan.time) return toast("Pick a time");
    }
    setBusy(true);
    try {
      await request({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: next, schedule: plan }) });
      toast("Saved");
    } catch (e) {
      toast(message(e));
    }
    setBusy(false);
  };

  return (
    <section className="card">
      <div className="row sp"><h2>Printer settings</h2><span className={`tag ${tone}`}>{label}</span></div>
      <div className="sm mute">{detail}</div>
      <button type="button" className="btn s" onClick={() => { setData(null); setReload(reload + 1); }}>Check again</button>

      <div className="row sp">
        <div>
          <div style={{ fontWeight: 800 }}>Require password</div>
          <div className="sm mute">{settings.requirePassword ? "Everyone has to sign in" : "Anyone with the link can print. Devices still need your password."}</div>
        </div>
        <Switch on={settings.requirePassword} label="Require password" onChange={(on) => (on ? setSettings({ ...settings, requirePassword: true }) : setOpening(true))} />
      </div>
      <div className="fldrow">
        <Field label="Link valid (minutes)"><input type="number" inputMode="numeric" min={1} max={60} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
        <Field label="Stay signed in (hours)"><input type="number" inputMode="numeric" min={1} max={72} value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
      </div>

      <div className="sm" style={{ fontWeight: 800 }}>Scheduled test print</div>
      {!schedule ? (
        <div className="note">The schedule can be changed when the print server is reachable.</div>
      ) : (
        <>
          <Segmented<ScheduleMode> value={schedule.mode} options={MODES} onChange={(mode) => edit({ mode })} />
          {schedule.mode === "interval" && (
            <Field label="Every how many days (1 to 30)"><input type="number" inputMode="numeric" min={1} max={30} value={every} onChange={(e) => setEvery(e.target.value)} /></Field>
          )}
          {schedule.mode === "weekly" && (
            <div className="days" role="group" aria-label="Days">
              {DAYS.map((name, i) => <button key={name} type="button" aria-pressed={schedule.days.includes(i)} onClick={() => edit({ days: toggle(schedule.days, i) })}>{name}</button>)}
            </div>
          )}
          {schedule.mode === "monthly" && (
            <div className="days" role="group" aria-label="Dates of the month">
              {DATES.map((d) => <button key={d} type="button" aria-pressed={schedule.dates.includes(d)} onClick={() => edit({ dates: toggle(schedule.dates, d) })}>{d}</button>)}
            </div>
          )}
          {schedule.mode !== "off" && <Field label="Time (print server clock)"><input type="time" value={schedule.time} onChange={(e) => edit({ time: e.target.value })} /></Field>}
          <div className="sm mute">Last test print: {data.server?.lastTest ? new Date(data.server.lastTest).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "never"}</div>
        </>
      )}

      <button type="button" className="btn p w" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
      {opening && <Confirm title="Turn the password off?" text="Anyone with the link can use your printer, ink and paper. Your devices and settings still need the password. Takes effect after Save." ok="Turn off" danger onClose={() => setOpening(false)} onOk={() => setSettings({ ...settings, requirePassword: false })} />}
    </section>
  );
}
