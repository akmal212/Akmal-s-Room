"use client";
import { useRef, useState } from "react";
import { DeviceCard, DeviceHeader, NoDevice, OfflineFoot } from "@/components/device";
import Icon from "@/components/Icon";
import { Field, Segmented } from "@/components/ui";
import { firstOf } from "@/lib/config";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { AC_MAX, AC_MIN, AC_PRESETS, acKey, acOff, acOn, fanLabel, flipAc, fanLocked, FANS, irOf, KEYS, modeLabel, MODES, rememberAc, type AcSetting } from "@/lib/devices/ir";
import { pad } from "@/lib/format";
import { publish } from "@/lib/mqtt";
import { notify, useStore, useTick } from "@/lib/store";
import { toast } from "@/lib/toast";

const SOURCES: Record<string, [string, string]> = { mqtt: ["Web", "b"], remote: ["Remote", "p"], timer: ["Timer", "a"], boot: ["Just booted", "m"] };
const countdown = (s: number) => {
  const t = Math.round(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(t % 60)}` : `${m}:${pad(t % 60)}`;
};

export default function AcPage() {
  useStore();
  const device = firstOf("ir");
  return device ? <Ac id={device.id} /> : <NoDevice title="AC" type="ir" />;
}

function Ac({ id }: { id: string }) {
  useTick();
  const online = isOnline(id);
  const ac = irOf(id);
  const lit = ac.on && online;
  const has = ac.last !== "NONE";
  // Pilihan yang belum terkirim (menunggu jeda).
  const [draft, setDraft] = useState<AcSetting | null>(null);
  const [fixing, setFixing] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  const set: AcSetting = draft ?? { mode: ac.mode, temp: ac.temp, fan: ac.fan };
  const locked = fanLocked(set.mode);
  const [source, tone] = SOURCES[ac.source] ?? [ac.source || "–", "m"];

  // Kalau AC menyala, kirim setelah jeda supaya ketukan beruntun tidak membanjiri IR.
  const change = (patch: Partial<AcSetting>) => {
    const next = { ...set, ...patch };
    clearTimeout(debounce.current);
    if (!ac.on) {
      rememberAc(id, next);
      setDraft(null);
      return notify();
    }
    setDraft(next);
    debounce.current = setTimeout(() => {
      acOn(id, next);
      setDraft(null);
    }, 400);
  };
  const power = (on: boolean) => {
    clearTimeout(debounce.current);
    setDraft(null);
    if (on) acOn(id, set);
    else acOff(id);
  };
  const dim = online ? "" : " dim";
  const keyState = (flag: (typeof KEYS)[number]["flag"]) => (!ac.on ? "–" : flag === "steps" ? `Moved ${ac.steps}×` : ac[flag] ? "On" : "Off");

  return (
    <>
      <DeviceHeader id={id} title="AC" />
      <div className="cols">
        <div className="col">
          <div className={`hero${lit ? "" : " off"}`} style={lit ? { background: "var(--cyan)" } : undefined}>
            <div className="row sp">
              <div className="sm" style={{ opacity: 0.8 }}>{!online ? offlineLabel(id) : ac.on ? "On" : has ? "Off" : "No command yet"}</div>
              {has && <span className={`tag ${tone} src`}>{source}</span>}
            </div>
            <div className="row sp">
              <div>
                <div className="screen">{set.mode === "fan" ? "Fan" : <>{set.temp}<small>°C</small></>}</div>
                <div style={{ fontWeight: 800 }}>{modeLabel(set.mode)} mode · fan {locked ? "auto" : fanLabel(set.fan)}</div>
              </div>
              <span className="bic" style={lit ? { background: "rgba(255,255,255,.6)", color: "#101410" } : undefined}><Icon name="ac" size={38} stroke={2} /></span>
            </div>
            <div className="grid2" style={{ gap: 10 }}>
              <button type="button" className="btn" style={{ background: "#fff", color: "#101410" }} disabled={!online} onClick={() => power(true)}><Icon name="power" size={18} stroke={2.4} />Turn on</button>
              <button type="button" className="btn" style={{ background: "#101410", color: "#F0F4E8" }} disabled={!online} onClick={() => power(false)}>Turn off</button>
            </div>
            {!online ? <OfflineFoot id={id} /> : <div className="sm" style={{ opacity: 0.8 }}>Based on the last command. IR is one-way, so the real AC may differ.</div>}
          </div>

          <section className={`card${dim}`}>
            <div className="row sp"><h2>Temperature</h2><span className="sm mute">{set.mode === "fan" ? "Not used in Fan mode" : ac.on ? "Sent right away" : "Used when turning on"}</span></div>
            <div className="stp">
              <button type="button" className="btn" aria-label="Lower temperature" disabled={!online || set.mode === "fan" || set.temp <= AC_MIN} onClick={() => change({ temp: set.temp - 1 })}><Icon name="minus" stroke={2.6} /></button>
              <div className="stv" role="status">{set.mode === "fan" ? "–" : set.temp}<small>°C</small></div>
              <button type="button" className="btn" aria-label="Raise temperature" disabled={!online || set.mode === "fan" || set.temp >= AC_MAX} onClick={() => change({ temp: set.temp + 1 })}><Icon name="plus" stroke={2.6} /></button>
            </div>
            <h2>Mode</h2>
            <div className="q">
              {MODES.map(([key, label]) => <button key={key} type="button" className="fx" aria-pressed={set.mode === key} disabled={!online} onClick={() => change({ mode: key })}>{label}</button>)}
            </div>
            <div className="row sp"><h2>Fan speed</h2>{locked && <span className="sm mute">Automatic in {modeLabel(set.mode)} mode</span>}</div>
            <div className="mins">
              {FANS.map(([key, label]) => <button key={key} type="button" className="fx" aria-pressed={!locked && set.fan === key} disabled={!online || locked} onClick={() => change({ fan: key })}>{label}</button>)}
            </div>
            <div className="row sp"><h2>Other buttons</h2><button type="button" className="fx" aria-pressed={fixing} disabled={!ac.on} onClick={() => setFixing(!fixing)}>{fixing ? "Done" : "Sync"}</button></div>
            {fixing && <div className="note">Tap a button to correct what’s shown. Nothing is sent to the AC.</div>}
            <div className="keys">
              {KEYS.map((k) => (
                <button key={k.code} type="button" className={`btn key${ac.on && k.flag !== "steps" && ac[k.flag] ? " lit" : ""}`} disabled={fixing ? !ac.on : !online} onClick={() => (fixing ? flipAc(id, k.flag) : acKey(id, k.code))}>
                  {k.label}
                  <small>{keyState(k.flag)}</small>
                </button>
              ))}
            </div>
            <div className="sm mute">Tracked by this web from buttons pressed (web and real remote), not reported by the AC.</div>
          </section>
        </div>

        <div className="col">
          <Timer id={id} online={online} timerOn={ac.timerOn} timerOff={ac.timerOff} />
          <Advanced id={id} online={online} />
          <DeviceCard id={id} name="AC" portalText="The device opens the IR-AC-Setup-XXXX WiFi (192.168.4.1) so you can change WiFi or broker. While the portal is open, web commands may be delayed." />
        </div>
      </div>
    </>
  );
}

function Timer({ id, online, timerOn, timerOff }: { id: string; online: boolean } & Pick<ReturnType<typeof irOf>, "timerOn" | "timerOff">) {
  const [action, setAction] = useState<"ON" | "OFF">("OFF");
  const [minutes, setMinutes] = useState("30");
  const [temp, setTemp] = useState(22);
  const timers = [
    timerOn && { key: "on", label: `Turn on at ${timerOn.temp}°C in`, left: timerOn.left },
    timerOff && { key: "off", label: "Turn off in", left: timerOff.left },
  ].filter((t) => !!t);

  const start = () => {
    const min = parseInt(minutes, 10);
    if (!(min >= 1 && min <= 1440)) return toast("Enter minutes from 1 to 1440");
    publish(id, "cmd", { timer: { action, min, ...(action === "ON" && { temp }) } });
  };

  return (
    <section className={`card${online ? "" : " dim"}`}>
      <div className="row sp"><h2>Timer</h2>{timers.length > 0 && <span className="tag a">{timers.length} active</span>}</div>
      {timers.map((t) => (
        <div key={t.key} className="trow">
          <div className="grow">
            <div style={{ fontWeight: 800 }}>{t.label}</div>
            <div className="cd">{countdown(t.left)}</div>
          </div>
          <button type="button" className="btn s" disabled={!online} onClick={() => publish(id, "cmd", { timer_cancel: t.key })}>Cancel</button>
        </div>
      ))}
      <Segmented value={action} options={[["OFF", "Turn off later"], ["ON", "Turn on later"]]} onChange={setAction} />
      {action === "ON" && (
        <>
          <div className="row w">
            {AC_PRESETS.map((t) => <button key={t} type="button" className="fx" aria-pressed={temp === t} onClick={() => setTemp(t)}>{t}°C</button>)}
          </div>
          <div className="note">The on timer only supports 20 to 22°C in Auto mode.</div>
        </>
      )}
      <div className="mins">
        {[15, 30, 60, 120].map((m) => <button key={m} type="button" className="fx" aria-pressed={minutes === String(m)} onClick={() => setMinutes(String(m))}>{m < 60 ? `${m} min` : `${m / 60} hr`}</button>)}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <Field grow label="Minutes (1 to 1440)"><input type="number" min={1} max={1440} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
        <button type="button" className="btn p" style={{ height: 52 }} disabled={!online} onClick={start}>Set</button>
      </div>
      <div className="sm mute">The timer is stored on the ESP: it survives automatic restarts but is lost if the ESP loses power.</div>
    </section>
  );
}

function Advanced({ id, online }: { id: string; online: boolean }) {
  const [hex, setHex] = useState("");
  const send = () => {
    const code = hex.trim().replace(/^0x/i, "").toUpperCase();
    if (!/^[0-9A-F]{1,6}$/.test(code) || !parseInt(code, 16)) return toast("Enter a hex code of 1 to 6 digits");
    acKey(id, code);
  };
  return (
    <details className="card adv">
      <summary>Advanced: send COOLIX code</summary>
      <div className="row" style={{ gap: 10 }}>
        <Field grow label="24-bit hex code"><input className="mono" style={{ textTransform: "uppercase" }} maxLength={6} placeholder="B21F78" autoComplete="off" spellCheck={false} value={hex} onChange={(e) => setHex(e.target.value)} /></Field>
        <button type="button" className="btn b" style={{ height: 52 }} disabled={!online} onClick={send}><Icon name="send" size={18} stroke={2.4} />Send</button>
      </div>
      <div className="sm mute">For remote buttons that aren’t listed here.</div>
    </details>
  );
}
