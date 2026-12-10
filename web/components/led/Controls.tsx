"use client";
import { Swatches } from "./shared";
import { Slider } from "@/components/ui";
import { changeLed, EFFECTS, lampOf, stepLedCount } from "@/lib/devices/lamp";
import { holdOn, publish, throttle } from "@/lib/mqtt";
import { patchTopic } from "@/lib/store";

export default function LedControls({ id, online }: { id: string; online: boolean }) {
  const { led } = lampOf(id);
  // Selama digeser: kirim dibatasi (throttle), tampilan langsung ikut.
  const live = (key: "brightness" | "speed" | "color", value: number | string, done = false) => {
    const patch = key === "color" ? { color: value, power: "ON" } : { [key]: value };
    holdOn(id);
    throttle(key + id, () => publish(id, "led/set", patch), done);
    patchTopic(id, "led/state", patch);
  };
  const label = { fontSize: 14 };

  return (
    <div className="cols">
      <div className="col">
      <section className="card">
        <div className={led.on && led.effect.startsWith("rainbow") ? "rb" : ""} style={{ height: 18, border: "1.5px solid var(--line)", borderRadius: 6, background: led.on ? led.color : "var(--track)" }} />
        <div>
          <div className="row sp"><span className="sm mute" style={label}>Color</span><b className="mono">{led.color.toUpperCase()}</b></div>
          <div style={{ marginTop: 8 }}>
            <Swatches value={led.color} disabled={!online} onPick={(color) => changeLed(id, { color, power: "ON" })} onCustom={(color) => live("color", color)} />
          </div>
        </div>
        <div>
          <div className="row sp"><span className="sm mute" style={label}>Brightness</span><b>{led.brightness}%</b></div>
          <Slider label="Brightness" value={led.brightness} disabled={!online} onSlide={(v, done) => live("brightness", v, done)} />
        </div>
        <div>
          <div className="row sp"><span className="sm mute" style={label}>Animation speed</span><b>{led.speed}</b></div>
          <Slider label="Speed" min={1} color="var(--pink)" value={led.speed} disabled={!online} onSlide={(v, done) => live("speed", v, done)} />
        </div>
      </section>

      </div>
      <div className="col">
      <section className="card">
        <h2>Animation effect</h2>
        <div className="row w">
          {Object.entries(EFFECTS).map(([key, name]) => (
            <button key={key} type="button" className="fx" aria-pressed={led.effect === key} disabled={!online} onClick={() => changeLed(id, { effect: key, power: "ON" })}>{name}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="row" style={{ gap: 10 }}>
          {([["count", "Total LEDs"], ["active", "Lit"]] as const).map(([key, text]) => (
            <div key={key} className="fld grow">
              <span className="sm mute">{text}</span>
              <div className="row sp">
                <b style={{ font: "800 24px var(--font-display)" }}>{led[key]}</b>
                <span className="row" style={{ gap: 6 }}>
                  {[-1, 1].map((d) => (
                    <button key={d} type="button" className="btn s sq" disabled={!online} aria-label={`${d < 0 ? "Decrease" : "Increase"} ${text}`} onClick={() => stepLedCount(id, key, d)}>{d < 0 ? "−" : "+"}</button>
                  ))}
                </span>
              </div>
            </div>
          ))}
        </div>
        {led.mode === "normal" ? (
          <button type="button" className="btn b w" disabled={!online} onClick={() => publish(id, "led/scan", "START")}>Scan strip (find LED count)</button>
        ) : (
          <>
            <div className="note">{led.mode === "scan" ? "Scan mode: LEDs light up one by one. Press Stop when the last LED lights up." : "Adjust mode: set Total LEDs with + and −, then press Done."}</div>
            <div className="row" style={{ gap: 10 }}>
              <button type="button" className={`btn grow ${led.mode === "scan" ? "b" : "p"}`} onClick={() => publish(id, "led/scan", led.mode === "scan" ? "STOP" : "DONE")}>{led.mode === "scan" ? "Stop" : "Done"}</button>
              <button type="button" className="btn grow" onClick={() => publish(id, "led/scan", "CANCEL")}>Cancel</button>
            </div>
          </>
        )}
      </section>
      </div>
    </div>
  );
}
