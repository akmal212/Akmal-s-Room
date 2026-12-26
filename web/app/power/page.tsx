"use client";
import { Chart } from "@/components/charts";
import { CardTitle, DeviceCard, DeviceHeader, NoDevice, OfflineFoot } from "@/components/device";
import Icon from "@/components/Icon";
import { Segmented } from "@/components/ui";
import { firstOf } from "@/lib/config";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { powerOf, setBacklight, useHistory } from "@/lib/devices/power";
import { duration } from "@/lib/format";
import { secondsSince, useStore, useTick } from "@/lib/store";

const BACKLIGHT = [["10", "10 s"], ["30", "30 s"], ["60", "1 min"], ["300", "5 min"], ["0", "Always"]] as const;
const kwh = (n?: number) => (n == null ? "–" : `${n.toFixed(2)} kWh`);

function sheetsText(state: string, age?: number) {
  if (state === "ok") return `Last saved ${age == null ? "" : `${duration(age)} ago`}`;
  if (state === "off") return "Not set up in the firmware (SHEETS_URL is empty)";
  if (state === "error") return "The last save failed, trying again in 5 minutes";
  return "Waiting for the first save";
}

export default function PowerPage() {
  useStore();
  useTick();
  const { history, error } = useHistory();
  const device = firstOf("power");
  if (!device) return <NoDevice title="Power" type="power" />;
  const id = device.id;
  const online = isOnline(id);
  const P = powerOf(id);
  const live = online && P.ok;
  const show = (value: number, digits: number, unit: string) => (live ? `${value.toFixed(digits)} ${unit}`.trim() : "–");
  const details: [string, string][] = [
    ["Voltage", show(P.v, 1, "V")],
    ["Current", show(P.i, 3, "A")],
    ["Power factor", show(P.pf, 2, "")],
    ["Frequency", show(P.hz, 1, "Hz")],
    ["Meter total", show(P.e, 2, "kWh")],
    ["Peak today", history?.peakToday == null ? "–" : `${Math.round(history.peakToday)} W`],
  ];

  return (
    <>
      <DeviceHeader id={id} title="Power" />
      <div className="cols">
        <div className="col">
          <div className={`hero${live ? "" : " off"}`} style={live ? { background: "var(--accent)" } : undefined}>
            <div className="row sp">
              <div>
                <div className="sm" style={{ opacity: 0.8 }}>Power now</div>
                <div className="stt tnum">{!online ? offlineLabel(id) : !P.has ? "Waiting" : !P.ok ? "No reading" : `${P.p.toFixed(P.p < 100 ? 1 : 0)} W`}</div>
              </div>
              <span className="bic" style={live ? { background: "rgba(255,255,255,.6)", color: "#101410" } : undefined}><Icon name="bolt" size={38} stroke={2} /></span>
            </div>
            <div className="inset">
              <div className="kv"><span>Today</span><b className="tnum">{kwh(history?.kwhToday)}</b></div>
              <div className="kv"><span>This month</span><b className="tnum">{kwh(history?.kwhMonth)}</b></div>
            </div>
            {!online ? (
              <OfflineFoot id={id} />
            ) : (
              <div className="sm" style={{ opacity: 0.8 }}>{!P.has ? "Waiting for the first data from the device" : !P.ok ? "The PZEM sensor does not answer. Check its wiring and mains supply." : `Updated ${secondsSince(id, "status")}s ago`}</div>
            )}
          </div>

          <section className="card">
            <h2>Details</h2>
            <dl className="wx-details">
              {details.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd className="tnum">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card">
            <h2>Power today (W)</h2>
            {history ? <Chart label="Power today" unit=" W" color="var(--c-power)" zero data={history.today} /> : <div className="empty">{error || "Loading…"}</div>}
            <h2>Energy per day (kWh)</h2>
            {history ? <Chart label="Energy per day" unit=" kWh" color="var(--c-power)" type="bar" data={history.daily} /> : <div className="empty">{error || "Loading…"}</div>}
            {history && error && <div className="note">Update failed, showing the last data.</div>}
          </section>
        </div>

        <div className="col">
          <section className="card">
            <CardTitle icon="sun" title="Display light" sub="Turns off when the button is not used" />
            <Segmented value={String(P.backlight ?? "") as (typeof BACKLIGHT)[number][0]} options={BACKLIGHT} onChange={(s) => online && setBacklight(id, Number(s))} />
            <div className="sm mute">Press the button on the meter to turn the light on, press again for the next page.</div>
          </section>

          <section className="card">
            <CardTitle icon="server" title="Google Sheets" sub={online && P.has ? sheetsText(P.sheets, P.sheetsAge) : "–"} />
          </section>

          <DeviceCard id={id} name="power meter" portalText="The device opens the PowerMeter-Setup WiFi (192.168.4.1) so you can change its WiFi. The password is shown on its display. The portal closes after 5 minutes." />
        </div>
      </div>
    </>
  );
}
