"use client";
import { useState } from "react";
import { DeviceCard, DeviceHeader, NoDevice } from "@/components/device";
import Icon from "@/components/Icon";
import { Segmented, Slider, Switch } from "@/components/ui";
import { firstOf, getConfig } from "@/lib/config";
import { isOnline } from "@/lib/devices/common";
import { lampOf, saveSchedule, setDimmer, setDimmerLocal, setRelay } from "@/lib/devices/lamp";
import { holdOn, publish, throttle } from "@/lib/mqtt";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";

const TABS = [["control", "Controls"], ["schedule", "Schedule"]] as const;
const IO = ["Relay IN1, GPIO4", "Relay IN2, GPIO5"];

export default function LampPage() {
  useStore();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("control");
  const device = firstOf("lamp");
  if (!device) return <NoDevice title="Light" type="lamp" />;

  const id = device.id;
  const online = isOnline(id);

  return (
    <>
      <DeviceHeader id={id} title="Light" sub={tab === "schedule" ? "On and off times for each light" : undefined} />
      <Segmented value={tab} options={TABS} onChange={setTab} />
      {tab === "control" ? <Controls id={id} online={online} /> : <Schedule id={id} online={online} />}
    </>
  );
}

function Controls({ id, online }: { id: string; online: boolean }) {
  const L = lampOf(id);
  const relays = [
    { n: 1 as const, name: getConfig().r1, on: L.r1 },
    { n: 2 as const, name: getConfig().r2, on: L.r2 },
  ];
  const slide = (value: number, done: boolean) => {
    holdOn(id);
    throttle("pwm" + id, () => publish(id, "pwm/set", value), done);
    setDimmerLocal(id, value);
  };

  return (
    <>
<div className="cols">
<div className="col">
      <section className="card pad0">
        {relays.map((r, i) => (
          <div key={r.n}>
            {i > 0 && <div className="sep" />}
            <div className="row" style={{ padding: "12px 0" }}>
              <div className="ibox" style={{ background: r.on ? "var(--amber)" : "var(--card2)" }}><Icon name="bulb" /></div>
              <div className="grow">
                <div style={{ fontWeight: 800, fontSize: 15.5 }}>{r.name}</div>
                <div className="sm mute">{IO[i]}</div>
              </div>
              <Switch on={r.on} label={r.name} disabled={!online} onChange={(on) => setRelay(id, r.n, on)} />
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <div className="row sp">
          <h2>Dimmer</h2>
          {L.pwm !== L.saved && <span className="tag a">Not saved</span>}
        </div>
        <div className="big">{L.pwm}<span className="mute" style={{ fontSize: 24 }}>%</span></div>
        <Slider label="Dimmer" color="var(--amber)" value={L.pwm} disabled={!online} onSlide={slide} />
        <div className="q">
          {[0, 25, 50, 75, 100].map((v) => (
            <button key={v} type="button" className="btn" disabled={!online} onClick={() => setDimmer(id, v)}>{v || "Off"}</button>
          ))}
        </div>
        <div className="row sp" style={{ paddingTop: 12, borderTop: "1.5px solid var(--line)" }}>
          <div className="sm mute">
            Saved on device
            <div style={{ fontSize: 17, fontWeight: 800, color: "var(--fg)" }}>{L.saved}%</div>
          </div>
          <button type="button" className="btn p" disabled={!online} onClick={() => { publish(id, "pwm/save", "SAVE"); toast("Dimmer level saved on the device"); }}>Save</button>
        </div>
      </section>

</div>
<div className="col">
      <DeviceCard id={id} name="light" />
</div>
</div>
    </>
  );
}

function Schedule({ id, online }: { id: string; online: boolean }) {
  const { schedule } = lampOf(id);
  // Jam yang sedang diubah ditahan di sini supaya tidak tertimpa status yang masuk.
  const [draft, setDraft] = useState<Record<number, string>>({});
  const values = schedule.map((v, i) => draft[i] ?? v);
  const dirty = values.some((v, i) => v !== schedule[i]);

  const save = () => {
    if (!values.every((v) => /^\d\d:\d\d$/.test(v))) return toast("Fill in every time first");
    saveSchedule(id, values);
    setDraft({});
    toast("Schedule sent to the ESP32");
  };

  return (
    <section className="sgrp narrow" aria-label="Light schedule">
      {[getConfig().r1, getConfig().r2].map((name, relay) => (
        <div key={relay} className="lgrp">
          <div className="row" style={{ gap: 10 }}>
            <div className="ibox s32" style={{ background: relay ? "var(--card2)" : "var(--amber)", color: relay ? "var(--fg)" : "var(--on)" }}><Icon name="bulb" size={18} /></div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15.5, lineHeight: 1.2 }}>{name}</div>
              <div className="sm mute">{IO[relay]}</div>
            </div>
          </div>
          <div className="grid2" style={{ gap: 10 }}>
            {["On", "Off"].map((label, j) => {
              const i = relay * 2 + j;
              return (
                <label key={label} className="tcd">
                  <span className="row sp">
                    <span className="atag" style={{ background: j ? "var(--card2)" : "var(--accent)", color: j ? "var(--fg)" : "var(--on)" }}>{label}</span>
                    <span className="mute"><Icon name="pencil" size={15} stroke={2.4} /></span>
                  </span>
                  <span className="tv">{values[i] || "--:--"}</span>
                  <span className="sm mute">Every day</span>
                  <input type="time" aria-label={`${name}, ${label.toLowerCase()} time`} value={values[i]} disabled={!online} onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }} onChange={(e) => setDraft({ ...draft, [i]: e.target.value })} />
                </label>
              );
            })}
          </div>
        </div>
      ))}
      <div className="note">Each light has one on time and one off time, every day (WIB). The schedule runs on the ESP32, so you can close the web. Tap a time to change it.{dirty && <b> Not saved.</b>}</div>
      <button type="button" className={`btn w${dirty ? " p" : ""}`} style={{ height: 50, fontSize: 15 }} disabled={!online || !dirty} onClick={save}>
        <Icon name="check" size={20} stroke={2.6} />Save schedule
      </button>
    </section>
  );
}
