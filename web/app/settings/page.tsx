"use client";
import { useState } from "react";
import Icon from "@/components/Icon";
import LogoPicker from "@/components/LogoPicker";
import PrinterSettings from "@/components/PrinterSettings";
import { Confirm, Field, OnlineTag, PageHeader, Segmented, Switch } from "@/components/ui";
import { getConfig, saveConfig, type Config, type Device, type DeviceType } from "@/lib/config";
import { infoOf, isOnline, isPending } from "@/lib/devices/common";
import { connect, connection } from "@/lib/mqtt";
import { getSession, logout } from "@/lib/session";
import { notify, useStore } from "@/lib/store";
import { toast } from "@/lib/toast";

const TYPES: Record<DeviceType, string> = { lamp: "Light", fan: "Fan", ir: "AC (IR)", window: "Window", power: "Power meter" };
const THEMES = [["light", "Light"], ["dark", "Dark"], ["system", "System"]] as const;
const RESUME = [["10", "10 s"], ["30", "30 s"], ["60", "1 min"], ["300", "5 min"]] as const;
const CONNECTION = { on: ["Online", "g"], connecting: ["Connecting…", "m"], off: ["Offline", "r"], demo: ["Demo mode", "a"] } as const;
const update = (patch: Partial<Config>) => {
  saveConfig(patch);
  notify();
};

export default function SettingsPage() {
  useStore();
  const cfg = getConfig();
  const [city, setCity] = useState(cfg.wx.name);
  const [wiping, setWiping] = useState(false);
  const [status, tone] = CONNECTION[connection()];

  const text = (key: "room" | "name" | "r1" | "r2", label: string) => (
    <Field label={label}><input value={cfg[key]} autoComplete="off" onChange={(e) => update({ [key]: e.target.value })} /></Field>
  );
  const setDevice = (i: number, patch: Partial<Device>) => update({ devices: cfg.devices.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  const findCity = () => {
    if (city.trim().length < 2) return toast("Type a city name first");
    toast("Searching…");
    fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(city.trim()))
      .then((r) => r.json())
      .then((j) => {
        const g = j.results?.[0];
        if (!g) return toast("City not found");
        update({ wx: { name: g.name, lat: g.latitude, lon: g.longitude } });
        setCity(g.name);
        toast("Weather location: " + g.name);
      })
      .catch(() => toast("City search failed"));
  };

  return (
    <>
      <PageHeader title="Settings" sub="Saved in this browser only" />

<div className="cols">
<div className="col">
      <section className="card">
        <h2>Appearance</h2>
        <Segmented green value={cfg.theme} options={THEMES} onChange={(theme) => update({ theme })} />
        <div className="fldrow">{text("room", "Room name")}{text("name", "Your name")}</div>
        <div className="fldrow">{text("r1", "Relay 1")}{text("r2", "Relay 2")}</div>
      </section>

      <LogoPicker />

      <section className="card">
        <div className="row sp"><h2>Weather</h2><span className="tag m">{cfg.wx.name}</span></div>
        <form className="row" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); findCity(); }}>
          <Field grow label="City"><input value={city} placeholder="e.g. Semarang" autoComplete="off" onChange={(e) => setCity(e.target.value)} /></Field>
          <button type="submit" className="btn" style={{ height: 52 }}>Search</button>
        </form>
        <div className="sm mute">Data from Open-Meteo, refreshed every 15 minutes. Type a city name, then press Search.</div>
      </section>

      {getSession() === "in" && (
        <section className="card">
          <div className="sm mute">Signing out removes the device IDs from this browser.</div>
          <button type="button" className="btn w" onClick={() => logout()}>Log out</button>
        </section>
      )}

      <section className="card">
        <div className="sm mute">Removes the theme, names, device list, and broker settings from this browser. The ESP32 boards are not affected.</div>
        <button type="button" className="btn d w" onClick={() => setWiping(true)}>Clear all saved data</button>
      </section>
</div>
<div className="col">
      {getSession() === "in" && <PrinterSettings />}

      <section className="card">
        <div className="row sp"><h2>MQTT connection</h2><span className={`tag ${tone}`}>{status}</span></div>
        <div className="row sp">
          <div>
            <div style={{ fontWeight: 800 }}>Demo mode</div>
            <div className="sm mute">Simulated devices, no network</div>
          </div>
          <Switch on={cfg.demo} label="Demo mode" onChange={(demo) => { saveConfig({ demo }); connect(); }} />
        </div>
        <Field label="Broker address (WebSocket)"><input className="mono" style={{ fontSize: 13 }} value={cfg.broker} autoComplete="off" spellCheck={false} onChange={(e) => update({ broker: e.target.value })} /></Field>
        <div className="sm" style={{ fontWeight: 800 }}>Reconnect after away</div>
        <Segmented value={String(cfg.resume)} options={RESUME} onChange={(v) => update({ resume: Number(v) })} />
        <div className="sm mute">When you come back after being away longer than this, the app opens a new connection.</div>
        <div className="note">Public EMQX broker with no login. The random device IDs are the only protection, so don’t share them.</div>
      </section>

      <section className="card">
        <div className="row sp">
          <h2>Devices</h2>
          {!cfg.managed && <button type="button" className="btn s" onClick={() => update({ devices: [...cfg.devices, { id: "", type: "lamp" }] })}><Icon name="plus" size={16} stroke={2.6} />Add</button>}
        </div>
        {cfg.demo && <div className="sm mute">Demo mode is on: you see simulated devices, and the list below is not used.</div>}
        {cfg.devices.map((d, i) => (
          <div key={i} className="tg">
            <div className="row sp">
              <b>{(!cfg.demo && infoOf(d.id).name) || TYPES[d.type]}</b>
              <span className="row" style={{ gap: 8 }}>
                {!cfg.demo && d.id && <OnlineTag online={isOnline(d.id)} pending={isPending(d.id)} />}
                {!cfg.managed && <button type="button" className="btn s sq" aria-label="Remove device" onClick={() => update({ devices: cfg.devices.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>}
              </span>
            </div>
            {!cfg.managed && <div className="fldrow">
              <Field label="Device ID"><input className="mono" style={{ fontSize: 13 }} placeholder="lamp-xxxxxxxx" autoComplete="off" autoCapitalize="off" spellCheck={false} value={d.id} onChange={(e) => setDevice(i, { id: e.target.value.trim() })} /></Field>
              <Field label="Type"><select value={d.type} onChange={(e) => setDevice(i, { type: e.target.value as DeviceType })}>{Object.entries(TYPES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></Field>
            </div>}
          </div>
        ))}
        {cfg.managed && <div className="sm mute">This list comes from the server (DEVICES). Change it in Vercel, then redeploy.</div>}
        {!cfg.devices.length && <div className="empty" style={{ padding: 8 }}>No devices yet</div>}
        <button type="button" className="btn p w" onClick={() => { connect(); toast("Reconnecting…"); }}>Apply and reconnect</button>
      </section>
</div>
</div>
      {wiping && <Confirm title="Clear all data?" text="Settings in this browser go back to defaults." ok="Clear" danger onClose={() => setWiping(false)} onOk={() => { localStorage.removeItem("kamar-cfg"); location.reload(); }} />}
    </>
  );
}
