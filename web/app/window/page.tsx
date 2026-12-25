"use client";
import { useState } from "react";
import { DeviceCard, DeviceHeader, NoDevice, OfflineFoot } from "@/components/device";
import Icon from "@/components/Icon";
import { Field } from "@/components/ui";
import { firstOf, getConfig } from "@/lib/config";
import { demo } from "@/lib/demo";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { windowOf } from "@/lib/devices/window";
import { calibration } from "@/lib/events";
import { publish } from "@/lib/mqtt";
import { notify, secondsSince, useStore, useTick } from "@/lib/store";
import { toast } from "@/lib/toast";

const INK = { color: "#4D584E" };

export default function WindowPage() {
  useStore();
  const device = firstOf("window");
  return device ? <WindowView id={device.id} /> : <NoDevice title="Window" type="window" />;
}

function WindowView({ id }: { id: string }) {
  useTick();
  const online = isOnline(id);
  const w = windowOf(id);
  const live = online && w.has;
  const [draft, setDraft] = useState<string | null>(null);
  const [margin, setMargin] = useState("1.0");
  const threshold = draft ?? (w.has ? w.threshold.toFixed(1) : "");
  const cal = calibration[id];
  const busy = !!cal?.busy;
  const max = live ? Math.max(20, Math.ceil(Math.max(w.threshold * 2.5, w.distance * 1.15) / 5) * 5) : 20;
  const pct = (v: number) => `${Math.min(100, Math.max(0, (v / max) * 100))}%`;
  const state = w.closed ? "Closed" : "Open";

  const step = (delta: number) => {
    const n = parseFloat(threshold);
    if (!isNaN(n)) setDraft(Math.min(400, Math.max(2, n + delta)).toFixed(1));
  };
  const save = () => {
    const n = parseFloat(threshold);
    if (!(n >= 2 && n <= 400)) return toast("Enter a number from 2 to 400");
    publish(id, "cmd", { threshold: n });
    setDraft(null);
  };
  const calibrate = () => {
    const m = parseFloat(margin);
    if (!(m >= 0 && m <= 20)) return toast("Margin: enter a number from 0 to 20");
    const pending = { busy: true };
    calibration[id] = pending;
    setTimeout(() => {
      pending.busy = false;
      notify();
    }, 8000);
    setDraft(null);
    publish(id, "cmd", { calibrate: m });
    notify();
  };
  const dim = online ? "" : " dim";

  return (
    <>
      <DeviceHeader id={id} title="Window" />
<div className="cols">
<div className="col">
      <div className={`hero${live ? "" : " off"}`} style={live ? { background: w.closed ? "var(--accent)" : "var(--amber)" } : undefined}>
        <div className="row sp">
          <div>
            <div className="sm" style={{ opacity: 0.8 }}>Window status</div>
            <div className="stt">{!online ? offlineLabel(id) : !w.has ? "Waiting" : state}</div>
          </div>
          <span className="bic" style={live ? { background: "rgba(255,255,255,.6)", color: "#101410" } : undefined}><Icon name={w.has && !w.closed ? "windowo" : "window"} size={38} stroke={2} /></span>
        </div>
        {live && (
          <div className="inset">
            <div className="row sp" style={{ alignItems: "flex-end" }}>
              <div className="dnum">{w.distance > 0 ? w.distance.toFixed(1) : "–"}<small> cm</small></div>
              <div className="sm" style={{ ...INK, textAlign: "right" }}>{w.distance > 0 ? "Distance to metal plate" : "No echo"}<br />Threshold {w.threshold.toFixed(1)} cm</div>
            </div>
            <div className="gauge" role="img" aria-label={`Distance ${w.distance > 0 ? w.distance.toFixed(1) + " cm" : "not readable"}, threshold ${w.threshold.toFixed(1)} cm`}>
              <div className="trk"><div className="zc" style={{ width: pct(w.threshold) }} /></div>
              <div className="nd" style={{ left: pct(w.distance), opacity: w.distance > 0 ? 1 : 0 }} />
            </div>
            <div className="row sp sm" style={{ ...INK, gap: 8 }}>
              <span>0 cm</span>
              <span className="row" style={{ gap: 10 }}>
                <span className="lg"><i className="sw16" style={{ background: "var(--accent)", borderColor: "#101410" }} />Closed</span>
                <span className="lg"><i className="sw16" style={{ background: "var(--amber)", borderColor: "#101410" }} />Open</span>
              </span>
              <span>{max} cm</span>
            </div>
          </div>
        )}
        {!online && w.has && (
          <div className="inset">
            <div className="sm" style={INK}>Last reading</div>
            <div style={{ font: "800 20px var(--font-display)" }}>{state}{w.distance > 0 && ` · ${w.distance.toFixed(1)} cm`}</div>
            <div className="sm" style={INK}>Threshold {w.threshold.toFixed(1)} cm</div>
          </div>
        )}
        {!online ? <OfflineFoot id={id} /> : <div className="sm" style={{ opacity: 0.8 }}>{live ? `Updated ${secondsSince(id, "status")}s ago · read and sent every 5s` : "Waiting for the first data from the device"}</div>}
      </div>

      {getConfig().demo && <button type="button" className="btn dash w" onClick={() => demo.toggleWindow(id)}>Demo: open / close window</button>}
</div>
<div className="col">
      <section className={`card${dim}`}>
        <div className="row sp"><h2>Distance threshold</h2><span className="tag m mono">{w.has ? `${w.threshold.toFixed(1)} cm` : "–"}</span></div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sq" aria-label="Decrease by 0.5 cm" disabled={!online} onClick={() => step(-0.5)}><Icon name="minus" size={18} stroke={2.6} /></button>
          <Field grow label="Threshold (cm, 2 to 400)"><input type="number" step={0.1} inputMode="decimal" disabled={!online} value={threshold} onChange={(e) => setDraft(e.target.value)} /></Field>
          <button type="button" className="btn sq" aria-label="Increase by 0.5 cm" disabled={!online} onClick={() => step(0.5)}><Icon name="plus" size={18} stroke={2.6} /></button>
        </div>
        <div className="grid2" style={{ gap: 10 }}>
          <button type="button" className="btn p" disabled={!online} onClick={save}>Save</button>
          <button type="button" className="btn" disabled={!online} onClick={() => { setDraft(null); publish(id, "cmd", "/threshold"); }}>Read from device</button>
        </div>
        <div className="note">A distance below the threshold means the window is closed. The threshold is stored permanently on the ESP8266.</div>
      </section>

      <section className={`card${dim}`}>
        <h2>Auto calibration</h2>
        <div className="sm mute">Close the window fully and don’t touch it, then press Calibrate. Threshold = closed distance + margin.</div>
        <div className="row" style={{ gap: 10 }}>
          <Field grow label="Margin (cm, 0 to 20)"><input type="number" step={0.1} inputMode="decimal" disabled={!online} value={margin} onChange={(e) => setMargin(e.target.value)} /></Field>
          <button type="button" className="btn b" style={{ height: 52 }} disabled={!online || busy} onClick={calibrate}>{busy ? "Measuring…" : <><Icon name="scan" size={20} stroke={2.4} />Calibrate</>}</button>
        </div>
        {cal?.result && <div className={`tag ${cal.result.ok ? "g" : "r"}`} style={{ height: "auto", padding: "7px 10px", whiteSpace: "normal" }}>{cal.result.text}</div>}
      </section>

      <DeviceCard id={id} name="window" portalText="The device creates a WiFi network named Jendela-Setup-XXXX. Connect your phone to it, open 192.168.4.1, then change the WiFi or broker." />
</div>
</div>
    </>
  );
}
