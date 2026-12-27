"use client";
// Lembar-lembar halaman Power: atur gauge dan tarif, hapus data Google Sheets.
import { useState, type FormEvent } from "react";
import { Field, Segmented, Sheet } from "./ui";
import { deleteHistory, type Deleted } from "@/lib/devices/power";
import { pad } from "@/lib/format";
import { GAUGE_KEYS, parseSettings, type GaugeKey, type GaugeRange, type PowerSettings } from "@/lib/power-settings";
import { toast } from "@/lib/toast";

const NAMES: Record<GaugeKey, string> = { p: "Power (W)", v: "Voltage (V)", i: "Current (A)", pf: "Power factor" };
const PARTS: [keyof GaugeRange, string][] = [["min", "Min"], ["a", "Zone 2 from"], ["b", "Zone 3 from"], ["max", "Max"]];
const message = (e: unknown) => (e instanceof Error && e.message) || "Something went wrong";

export function SettingsSheet({ settings, onSave, onClose }: { settings: PowerSettings; onSave: (s: PowerSettings) => Promise<void>; onClose: () => void }) {
  const [tariff, setTariff] = useState(settings.tariff ? String(settings.tariff) : "");
  const [gauges, setGauges] = useState(() => Object.fromEntries(GAUGE_KEYS.map((k) => [k, Object.fromEntries(PARTS.map(([p]) => [p, String(settings.gauges[k][p])]))])));
  const [error, setError] = useState("");

  const submit = (close: () => void) => (e: FormEvent) => {
    e.preventDefault();
    const number = (s: string) => (s.trim() === "" ? NaN : Number(s));
    const next = parseSettings({
      tariff: tariff.trim() === "" ? 0 : Number(tariff),
      gauges: Object.fromEntries(GAUGE_KEYS.map((k) => [k, Object.fromEntries(PARTS.map(([p]) => [p, number(gauges[k][p])]))])),
    });
    if (!next) return setError("Each gauge needs Min < Max, with both zone limits between them in order.");
    onSave(next).then(
      () => toast("Saved"),
      (err) => toast(`Saved on this device only. ${message(err)}`),
    );
    close();
  };

  return (
    <Sheet title="Gauges and price" onClose={onClose}>
      {(close) => (
        <form onSubmit={submit(close)} style={{ display: "contents" }}>
          <Field label="Price per kWh (Rp)">
            <input type="number" inputMode="decimal" min={0} step="any" value={tariff} placeholder="Not set" onChange={(e) => setTariff(e.target.value)} />
          </Field>
          {GAUGE_KEYS.map((k) => (
            <fieldset key={k} className="gset">
              <legend>{NAMES[k]}</legend>
              {PARTS.map(([p, label]) => (
                <Field key={p} label={label}>
                  <input type="number" inputMode="decimal" step="any" value={gauges[k][p]} onChange={(e) => setGauges({ ...gauges, [k]: { ...gauges[k], [p]: e.target.value } })} />
                </Field>
              ))}
            </fieldset>
          ))}
          {error && <div className="note" role="alert">{error}</div>}
          <button type="submit" className="btn p">Save</button>
        </form>
      )}
    </Sheet>
  );
}

const MODES = [["older", "Older than"], ["range", "From – to"], ["all", "Everything"]] as const;
const AGES = [["3", "3 months"], ["6", "6 months"], ["12", "1 year"]] as const;

/** Tanggal awal dan akhir (ikut terhapus) dari pilihan di layar. */
function span(mode: string, months: string, from: string, to: string): [string, string] | null {
  if (mode === "all") return ["2000-01-01", "9999-12-31"];
  if (mode === "range") return from && to && from <= to ? [from, to] : null;
  const d = new Date();
  d.setMonth(d.getMonth() - Number(months));
  d.setDate(d.getDate() - 1);
  return ["2000-01-01", `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`];
}

export function DeleteSheet({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [mode, setMode] = useState<(typeof MODES)[number][0]>("older");
  const [months, setMonths] = useState<(typeof AGES)[number][0]>("3");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [found, setFound] = useState<(Deleted & { dates: [string, string] }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dates = span(mode, months, from, to);
  // pratinjau hanya berlaku untuk pilihan yang sama
  const preview = found && dates && found.dates.join() === dates.join() ? found : null;

  const run = async (dryRun: boolean, close: () => void) => {
    if (!dates) return;
    setBusy(true);
    setError("");
    try {
      const result = await deleteHistory(dates[0], dates[1], dryRun);
      if (dryRun) setFound({ ...result, dates });
      else {
        toast(`Deleted ${result.rows} rows`);
        onDone();
        close();
      }
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  };

  return (
    <Sheet title="Delete history" onClose={onClose}>
      {(close) => (
        <>
          <Segmented value={mode} options={MODES} onChange={setMode} />
          {mode === "older" && <Segmented value={months} options={AGES} onChange={setMonths} />}
          {mode === "range" && (
            <div className="fldrow">
              <Field label="From"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            </div>
          )}
          {preview && (
            <div className="note" role="status">
              {preview.rows || preview.days
                ? `${preview.rows.toLocaleString("en-GB")} rows and ${preview.days} daily totals, from ${preview.first} to ${preview.last}, will be deleted from Google Sheets.`
                : "There is no data in that period."}
            </div>
          )}
          {error && <div className="note" role="alert">{error}</div>}
          {preview && (preview.rows > 0 || preview.days > 0) ? (
            <button type="button" className="btn d" disabled={busy} onClick={() => run(false, close)}>{busy ? "Deleting…" : "Delete"}</button>
          ) : (
            <button type="button" className="btn" disabled={busy || !dates} onClick={() => run(true, close)}>{busy ? "Checking…" : "Check what will be deleted"}</button>
          )}
        </>
      )}
    </Sheet>
  );
}
