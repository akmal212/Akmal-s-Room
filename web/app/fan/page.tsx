"use client";
import { DeviceCard, DeviceHeader, NoDevice, OfflineFoot } from "@/components/device";
import Icon from "@/components/Icon";
import { firstOf } from "@/lib/config";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { fanOf, setFan } from "@/lib/devices/fan";
import { duration } from "@/lib/format";
import { secondsSince, topic, useStore, useTick } from "@/lib/store";

const SOURCES: Record<string, [string, string]> = { MQTT: ["Web", "b"], Button: ["Button", "g"], IR: ["IR remote", "p"], Boot: ["Just booted", "m"] };

export default function FanPage() {
  useStore();
  useTick();
  const device = firstOf("fan");
  if (!device) return <NoDevice title="Fan" type="fan" />;
  const id = device.id;
  const online = isOnline(id);
  const fan = fanOf(id);
  const lit = fan.on && online;
  const has = topic(id, "status") !== undefined;
  const [source, tone] = SOURCES[fan.source] ?? [fan.source || "–", "m"];

  return (
    <>
      <DeviceHeader id={id} title="Fan" />
<div className="cols">
<div className="col">
      <div className={`hero${lit ? "" : " off"}`} style={lit ? { background: "var(--blue)" } : undefined}>
        <div className="row sp">
          <div>
            <div className="sm" style={{ opacity: 0.8 }}>Fan status</div>
            <div className="stt">{!online ? offlineLabel(id) : !has ? "Waiting" : fan.on ? "On" : "Off"}</div>
            {lit && <div className="tnum" style={{ font: "800 22px var(--font-display)", marginTop: 2 }}>{duration(fan.onSeconds)}</div>}
          </div>
          <span className={`bic${lit ? " spin" : ""}`} style={lit ? { background: "rgba(255,255,255,.6)", color: "#101410" } : undefined}><Icon name="fan" size={38} stroke={2} /></span>
        </div>
        {has && (
          <div className="inset">
            <div className="kv"><span>Last changed by</span><span className={`tag ${tone} src`}>{source}</span></div>
          </div>
        )}
        <div className="grid2" style={{ gap: 10 }}>
          <button type="button" className="btn" style={{ background: "#fff", color: "#101410" }} disabled={!online} onClick={() => setFan(id, true)}><Icon name="power" size={18} stroke={2.4} />Turn on</button>
          <button type="button" className="btn" style={{ background: "#101410", color: "#F0F4E8" }} disabled={!online} onClick={() => setFan(id, false)}>Turn off</button>
        </div>
        {!online ? (
          <OfflineFoot id={id} />
        ) : (
          <div className="sm" style={{ opacity: 0.8 }}>{has ? `Updated ${secondsSince(id, "status")}s ago · the fan buttons and IR remote still work` : "Waiting for the first data from the device"}</div>
        )}
      </div>
</div>
<div className="col">
      <DeviceCard id={id} name="fan" />
</div>
</div>
    </>
  );
}
