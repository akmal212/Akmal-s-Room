"use client";
import { useState } from "react";
import { Chart } from "@/components/charts";
import { CardTitle, DeviceCard, DeviceHeader, NoDevice, OfflineFoot } from "@/components/device";
import { Gauge, ZONE, type Zones } from "@/components/Gauge";
import Icon from "@/components/Icon";
import { DeleteSheet, SettingsSheet } from "@/components/power";
import { Confirm, Segmented } from "@/components/ui";
import { firstOf } from "@/lib/config";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { powerOf, resetEnergy, rupiah, setBacklight, useHistory, usePowerSettings, type Range } from "@/lib/devices/power";
import { duration } from "@/lib/format";
import type { GaugeKey } from "@/lib/power-settings";
import { secondsSince, useStore, useTick } from "@/lib/store";
import { toast } from "@/lib/toast";

const BACKLIGHT = [["10", "10 s"], ["30", "30 s"], ["60", "1 min"], ["300", "5 min"], ["0", "Always"]] as const;
const RANGE_OPTIONS = [["1h", "1H"], ["6h", "6H"], ["24h", "24H"], ["3d", "3D"], ["7d", "7D"], ["30d", "30D"]] as const;
const RISING: Zones = [ZONE.good, ZONE.warn, ZONE.bad];
const GAUGES: { key: GaugeKey; label: string; unit: string; digits: number; zones: Zones }[] = [
  { key: "p", label: "Power", unit: "W", digits: 0, zones: RISING },
  { key: "v", label: "Voltage", unit: "V", digits: 1, zones: [ZONE.warn, ZONE.good, ZONE.bad] },
  { key: "i", label: "Current", unit: "A", digits: 2, zones: RISING },
  { key: "pf", label: "Power factor", unit: "PF", digits: 2, zones: [ZONE.bad, ZONE.warn, ZONE.good] },
];

function sheetsText(state: string, age?: number) {
  if (state === "ok") return `Last saved ${age == null ? "" : `${duration(age)} ago`}`;
  if (state === "off") return "Not set up in the firmware (SHEETS_URL is empty)";
  if (state === "error") return "The last save failed, trying again in 5 minutes";
  return "Waiting for the first save";
}

export default function PowerPage() {
  useStore();
  useTick();
  const [range, setRange] = useState<Range>("24h");
  const [sheet, setSheet] = useState<"settings" | "delete" | "reset" | null>(null);
  const { summary, history, error, reload } = useHistory(range);
  const { settings, save } = usePowerSettings();
  const device = firstOf("power");
  if (!device) return <NoDevice title="Power" type="power" />;
  const id = device.id;
  const online = isOnline(id);
  const P = powerOf(id);
  const live = online && P.ok;
  const { tariff } = settings;
  const energy = (kwh?: number | null) => (kwh == null ? "–" : `${kwh.toFixed(2)} kWh`);
  const cost = (kwh?: number | null) => (kwh == null || !tariff ? "–" : rupiah(kwh * tariff));
  const withCost = (kwh?: number) => (kwh == null || !tariff ? energy(kwh) : `${energy(kwh)} · ${cost(kwh)}`);
  const watts = (n?: number | null) => (n == null ? "–" : `${Math.round(n)} W`);
  const details: [string, string][] = [
    ["Frequency", live ? `${P.hz.toFixed(1)} Hz` : "–"],
    ["Meter total", live ? energy(P.e) : "–"],
    ["Peak today", watts(summary?.peakToday)],
  ];
  const totals: [string, string][] = [
    ["Energy", energy(history?.total)],
    ["Cost", cost(history?.total)],
    ["Average power", watts(history?.avg)],
    ["Peak power", watts(history?.peak)],
  ];
  const list = (items: [string, string][]) => (
    <dl className="wx-details">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className="tnum">{value}</dd>
        </div>
      ))}
    </dl>
  );
  const waiting = <div className="empty">{error || "Loading…"}</div>;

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
              <div className="kv"><span>Today</span><b className="tnum">{withCost(summary?.kwhToday)}</b></div>
              <div className="kv"><span>This month</span><b className="tnum">{withCost(summary?.kwhMonth)}</b></div>
            </div>
            {!online ? (
              <OfflineFoot id={id} />
            ) : (
              <div className="sm" style={{ opacity: 0.8 }}>{!P.has ? "Waiting for the first data from the device" : !P.ok ? "The PZEM sensor does not answer. Check its wiring and mains supply." : `Updated ${secondsSince(id, "status")}s ago`}</div>
            )}
          </div>

          <section className="card">
            <div className="row sp">
              <h2>Live</h2>
              <button type="button" className="btn s" onClick={() => setSheet("settings")}><Icon name="gear" size={16} stroke={2.4} />Edit</button>
            </div>
            <div className="gauges">
              {GAUGES.map(({ key, ...g }) => (
                <Gauge key={key} {...g} value={live ? P[key] : null} range={settings.gauges[key]} />
              ))}
            </div>
            {!tariff && <div className="note">Set the price per kWh with Edit to see costs in rupiah.</div>}
          </section>

          <section className="card">
            <h2>Details</h2>
            {list(details)}
            <button type="button" className="btn" disabled={!live} onClick={() => setSheet("reset")}>Reset energy counter</button>
          </section>
        </div>

        <div className="col">
          <section className="card">
            <h2>History</h2>
            <Segmented value={range} options={RANGE_OPTIONS} onChange={setRange} />
            {list(totals)}
            <h2>Power (W)</h2>
            {history ? <Chart label="Power" unit=" W" color="var(--c-power)" zero data={history.power} /> : waiting}
            <h2>Energy (kWh)</h2>
            {history ? <Chart label="Energy" unit=" kWh" color="var(--c-power)" type="bar" data={history.energy} /> : waiting}
            {history && error && <div className="note">Update failed, showing the last data.</div>}
          </section>

          <section className="card">
            <CardTitle icon="server" title="Google Sheets" sub={online && P.has ? sheetsText(P.sheets, P.sheetsAge) : "–"} />
            <button type="button" className="btn" onClick={() => setSheet("delete")}>Delete history</button>
          </section>

          <section className="card">
            <CardTitle icon="sun" title="Display light" sub="Turns off when the button is not used" />
            <Segmented value={String(P.backlight ?? "") as (typeof BACKLIGHT)[number][0]} options={BACKLIGHT} onChange={(s) => online && setBacklight(id, Number(s))} />
            <div className="sm mute">Button on the meter: press to light the display, press again for the next page. Hold 5 seconds and release to reboot, or keep holding 10 seconds for the WiFi setup portal.</div>
          </section>

          <DeviceCard id={id} name="power meter" portalText="The device opens the PowerMeter-Setup WiFi (192.168.4.1) so you can change its WiFi. The password is shown on its display. The portal closes after 5 minutes." />
        </div>
      </div>
      {sheet === "settings" && <SettingsSheet settings={settings} onSave={save} onClose={() => setSheet(null)} />}
      {sheet === "delete" && <DeleteSheet onDone={reload} onClose={() => setSheet(null)} />}
      {sheet === "reset" && <Confirm title="Reset the energy counter?" text="The kWh total stored in the meter goes back to 0. The history in Google Sheets is kept." ok="Reset" danger onClose={() => setSheet(null)} onOk={() => { resetEnergy(id); toast("Reset command sent"); }} />}
    </>
  );
}
