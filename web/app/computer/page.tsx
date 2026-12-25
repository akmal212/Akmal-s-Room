"use client";
import { useState } from "react";
import { NoDevice } from "@/components/device";
import Icon from "@/components/Icon";
import { Confirm, Field, OnlineTag, PageHeader, Sheet } from "@/components/ui";
import { firstOf, getConfig } from "@/lib/config";
import { isOnline, isPending } from "@/lib/devices/common";
import { found, pingNotes, type Found } from "@/lib/events";
import { publish } from "@/lib/mqtt";
import { json, topic, useStore } from "@/lib/store";
import { toast } from "@/lib/toast";

type Computer = { id: number; name: string; mac: string; ip?: string; online?: boolean };
type Form = { name: string; mac: string; ip: string };

const listOf = (id: string) => {
  const list = json<Computer[]>(id, "wol/devices");
  return Array.isArray(list) ? list : [];
};
const look = (name: string) => (/server|nas|pi/i.test(name) ? ["server", "var(--pink)"] : /laptop|notebook/i.test(name) ? ["laptop", "var(--card2)"] : ["pc", "var(--amber)"]);

export default function ComputerPage() {
  useStore();
  const device = firstOf("lamp");
  return device ? <Computers id={device.id} /> : <NoDevice title="Computers" type="lamp (Wake-on-LAN runs on the light's ESP32)" />;
}

function Computers({ id }: { id: string }) {
  const online = isOnline(id);
  const list = listOf(id);
  const waiting = topic(id, "wol/devices") === undefined && !getConfig().demo;
  const [scanning, setScanning] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [removing, setRemoving] = useState<Computer | null>(null);

  return (
    <>
      <PageHeader title="Computers" sub={`Wake-on-LAN via the light's ESP32 · ${list.length} / 8 saved`} right={<OnlineTag online={online} pending={isPending(id)} labels={["ESP32 online", "ESP32 offline"]} />} />
      <button type="button" className="btn b w" style={{ height: 50, fontSize: 15 }} disabled={!online} onClick={() => setScanning(true)}><Icon name="scan" stroke={2.4} />Scan network</button>

<div className="cols">
<div className="col">
      {list.map((c) => {
        const note = pingNotes[`${id}/${c.id}`];
        const [label, tone] = note?.mismatch ? ["MAC mismatch", "a"] : c.online === true ? ["Online", "g"] : c.online === false ? ["Offline", "r"] : ["Not checked", "m"];
        const [icon, color] = look(c.name);
        return (
          <section key={c.id} className="card">
            <div className="row">
              <div className="ibox" style={{ background: color }}><Icon name={icon} /></div>
              <div className="grow">
                <div style={{ fontSize: 16, fontWeight: 800 }}>{c.name}</div>
                <div className="mono mute" style={{ fontSize: 12, lineHeight: 1.5 }}>{c.ip ?? "no IP"}<br />{c.mac}</div>
              </div>
              <span className={`tag ${tone}`}>{label}</span>
            </div>
            {note?.mismatch && <div className="sm mute">{note.text}</div>}
            <div className="row" style={{ gap: 8 }}>
              <span className="sm mute grow">{note ? (note.mismatch ? "" : note.text) : c.online == null ? "Press Ping to check" : ""}</span>
              <button type="button" className="btn s" disabled={!online || !c.ip} onClick={() => { publish(id, "wol/ping", c.id); toast("Checking…"); }}><Icon name="ping" size={18} stroke={2.4} />Ping</button>
              <button type="button" className="btn s p" disabled={!online} onClick={() => publish(id, "wol/wake", c.id)}><Icon name="power" size={18} stroke={2.4} />Wake</button>
              <button type="button" className="btn s sq" aria-label={`Remove ${c.name}`} disabled={!online} onClick={() => setRemoving(c)}><Icon name="trash" size={16} /></button>
            </div>
          </section>
        );
      })}
      {!list.length && <div className="empty">{waiting ? "Waiting for the list from the ESP32…" : "No saved computers yet. Scan the network or add one manually."}</div>}
</div>
<div className="col">
      <button type="button" className="btn dash w" disabled={!online || waiting} onClick={() => setForm({ name: "", mac: "", ip: "" })}><Icon name="plus" size={18} stroke={2.6} />Add manually</button>
      <div className="note">Status is only checked when you press Ping. The computer must support WOL (enabled in BIOS) and use a LAN cable.</div>
</div>
</div>

      {scanning && <ScanSheet id={id} onClose={() => setScanning(false)} onSave={(d) => setForm({ name: "", ...d })} />}
      {form && <SaveSheet id={id} initial={form} onClose={() => setForm(null)} />}
      {removing && <Confirm title={`Remove ${removing.name}?`} text="It will be removed from the list on the ESP32." ok="Remove" danger onClose={() => setRemoving(null)} onOk={() => publish(id, "wol/remove", removing.id)} />}
    </>
  );
}

function ScanSheet({ id, onClose, onSave }: { id: string; onClose: () => void; onSave: (d: Found) => void }) {
  useStore();
  const state = json<{ state: string; progress: number }>(id, "wol/scan/state") ?? { state: "idle", progress: 0 };
  const busy = state.state === "scanning";
  const final = json<Found[]>(id, "wol/scan/result");
  const results = (!busy && Array.isArray(final) && final.length ? final : Object.values(found[id] ?? {})).slice().sort((a, b) => a.ip.localeCompare(b.ip, "en", { numeric: true }));
  const saved = listOf(id).map((c) => c.mac.toUpperCase());

  return (
    <Sheet title="Scan network" onClose={onClose}>
      {(close) => (
        <>
          <section className="card">
            <div className="row sp"><b>{busy ? "Scanning /24 subnet" : results.length ? "Scan complete" : "Not scanned yet"}</b><b>{busy && `${state.progress}%`}</b></div>
            <div className="bar"><i style={{ width: `${busy ? state.progress : results.length ? 100 : 0}%` }} /></div>
            <div className="row sp">
              <span className="sm mute">Found {results.length} devices</span>
              <button type="button" className={`btn s${busy ? "" : " b"}`} onClick={() => publish(id, "wol/scan", busy ? "STOP" : "START")}>{busy ? "Stop" : results.length ? "Scan again" : "Start"}</button>
            </div>
          </section>
          {results.map((r) => (
            <div key={r.mac} className="trow">
              <div className="grow mono">
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{r.ip}</div>
                <div className="mute" style={{ fontSize: 11.5 }}>{r.mac}</div>
              </div>
              {saved.includes(r.mac.toUpperCase()) ? <span className="tag m">Saved</span> : <button type="button" className="btn s p" onClick={() => close(() => onSave(r))}>Save</button>}
            </div>
          ))}
        </>
      )}
    </Sheet>
  );
}

function SaveSheet({ id, initial, onClose }: { id: string; initial: Form; onClose: () => void }) {
  const [v, setV] = useState(initial);
  const input = (key: keyof Form, label: string, placeholder: string) => (
    <Field label={label}><input className={key === "name" ? "" : "mono"} placeholder={placeholder} autoComplete="off" spellCheck={false} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} /></Field>
  );

  return (
    <Sheet title="Save computer" onClose={onClose}>
      {(close) => (
        <form style={{ display: "contents" }} onSubmit={(e) => {
          e.preventDefault();
          if (!v.name.trim()) return toast("Name is empty");
          publish(id, "wol/add", { name: v.name.trim(), mac: v.mac.trim().toUpperCase(), ...(v.ip.trim() && { ip: v.ip.trim() }) });
          close();
        }}>
          {input("name", "Name", "Bedroom PC")}
          {input("mac", "MAC", "AA:BB:CC:DD:EE:FF")}
          {input("ip", "IP (optional, for Ping)", "192.168.1.20")}
          <button type="submit" className="btn p w">Save</button>
        </form>
      )}
    </Sheet>
  );
}
