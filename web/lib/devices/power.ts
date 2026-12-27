"use client";
import { useCallback, useEffect, useState } from "react";
import { getConfig } from "../config";
import { pad } from "../format";
import { publish } from "../mqtt";
import { DEFAULT_SETTINGS, parseSettings, type PowerSettings } from "../power-settings";
import { json, patchTopic } from "../store";
import type { Point } from "@/components/charts";

type Status = { ok?: boolean; v?: number; i?: number; p?: number; e?: number; hz?: number; pf?: number; backlight?: number; sheets?: string; sheets_age?: number };

export function powerOf(id: string) {
  const st = json<Status>(id, "status");
  return { has: !!st, ok: !!st?.ok, v: st?.v ?? 0, i: st?.i ?? 0, p: st?.p ?? 0, e: st?.e ?? 0, hz: st?.hz ?? 0, pf: st?.pf ?? 0, backlight: st?.backlight, sheets: st?.sheets ?? "", sheetsAge: st?.sheets_age };
}

export function setBacklight(id: string, seconds: number) {
  publish(id, "cmd", { backlight: seconds });
  patchTopic(id, "status", { backlight: seconds });
}

export const resetEnergy = (id: string) => publish(id, "cmd", "/reset_energy");

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

/* ---------- riwayat ---------- */

/** [jam ke belakang, menit per titik daya, menit per batang energi], sama dengan apps_script.gs. */
export const RANGES = { "1h": [1, 5, 5], "6h": [6, 5, 30], "24h": [24, 10, 60], "3d": [72, 30, 180], "7d": [168, 60, 1440], "30d": [720, 360, 1440] } as const;
export type Range = keyof typeof RANGES;

type Row = [number, number | null]; // [awal kotak waktu (ms), nilai]
/** Balasan Apps Script; daily = [tanggal, kWh, watt tertinggi]. */
type Raw = { power: Row[]; energy: Row[]; total: number | null; avg: number | null; peak: number | null; daily: [string, number, number][] };

const REFRESH_MS = 5 * 60000;
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const date = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Sampai 24 jam sumbu berisi jam; lebih dari itu berisi tanggal, ditulis di tengah malam saja. */
function points(rows: Row[], hours: number, minutes: number): Point[] {
  return rows.map(([ms, y]) => {
    const d = new Date(ms);
    if (hours <= 24) return { x: clock(d), y };
    if (minutes >= 1440) return { x: date(d), y };
    return { x: `${date(d)} ${clock(d)}`, short: d.getHours() * 60 + d.getMinutes() < minutes ? date(d) : "", y };
  });
}

function summarize(range: Range, raw: Raw) {
  const [hours, powerMin, energyMin] = RANGES[range];
  const now = dayKey(new Date());
  const row = raw.daily.find(([d]) => d === now);
  return {
    power: points(raw.power, hours, powerMin),
    energy: points(raw.energy, hours, energyMin),
    total: raw.total,
    avg: raw.avg,
    peak: raw.peak,
    kwhToday: row?.[1],
    peakToday: row?.[2],
    kwhMonth: raw.daily.reduce((sum, [d, kwh]) => (d.startsWith(now.slice(0, 7)) ? sum + kwh : sum), 0),
  };
}

function demoHistory(range: Range): Raw {
  const [hours, powerMin, energyMin] = RANGES[range];
  const now = Date.now();
  const watts = (ms: number) => {
    const d = new Date(ms), m = d.getHours() * 60 + d.getMinutes();
    return 90 + 60 * Math.sin(m / 230) ** 2 + (m > 1020 ? 320 : 0) + (m % 45 < 15 ? 70 : 0) + 25 * Math.sin(ms / 7e7);
  };
  const series = (minutes: number, value: (ms: number) => number): Row[] => {
    const size = minutes * 60000, n = (hours * 60) / minutes;
    const offset = -new Date().getTimezoneOffset() * 60000;
    const first = Math.floor((now + offset) / size) * size - offset - (n - 1) * size;
    return Array.from({ length: n }, (_, i) => [first + i * size, value(first + i * size)]);
  };
  const kwh = (start: number) => {
    let sum = 0;
    for (let t = start; t < Math.min(start + energyMin * 60000, now); t += 300000) sum += watts(t) / 12000;
    return Math.round(sum * 1000) / 1000;
  };
  const power = series(powerMin, (ms) => Math.round(watts(ms)));
  const energy = series(energyMin, kwh);
  const values = power.map(([, y]) => y!);
  const daily = Array.from({ length: 31 }, (_, i): [string, number, number] => {
    const d = new Date(now - (30 - i) * 86400000);
    return [dayKey(d), Math.round((4.2 + 1.6 * Math.sin(i * 1.7) + (i % 7 > 4 ? 1.2 : 0)) * 100) / 100, 545 + ((i * 37) % 90)];
  });
  return {
    power,
    energy,
    total: Math.round(energy.reduce((a, [, k]) => a + (k ?? 0), 0) * 1000) / 1000,
    avg: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    peak: Math.max(...values),
    daily,
  };
}

const api = async (path: string, init?: RequestInit) => {
  const response = await fetch(path, { cache: "no-store", ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body;
};

export function useHistory(range: Range) {
  const { demo } = getConfig();
  const [state, setState] = useState<{ range: Range; data: ReturnType<typeof summarize> } | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const raw: Raw = demo ? demoHistory(range) : await api(`/api/power?range=${range}`);
        if (!active) return;
        setState({ range, data: summarize(range, raw) });
        setError("");
      } catch (e) {
        if (active) setError((e instanceof Error && e.message) || "Couldn't load the history");
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [demo, range, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  // data rentang lain tetap dipakai untuk angka hari ini dan bulan ini, tapi grafiknya tidak
  return { summary: state?.data ?? null, history: state?.range === range ? state.data : null, error, reload };
}

export type Deleted = { rows: number; days: number; first: string | null; last: string | null };

export async function deleteHistory(from: string, to: string, dryRun: boolean): Promise<Deleted> {
  if (getConfig().demo) return { rows: 8640, days: 30, first: from < "2000-02-01" ? "2026-01-01" : from, last: to > "9000" ? dayKey(new Date()) : to };
  return api("/api/power", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, to, dryRun }) });
}

/* ---------- tarif dan batas gauge ---------- */

const KEY = "kamar-power";

function local() {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return null;
  }
}

/** Sumber utama Vercel Blob; salinan di browser dipakai saat demo atau Blob gagal. */
export function usePowerSettings() {
  const { demo } = getConfig();
  const [settings, setSettings] = useState<PowerSettings>(() => local() ?? DEFAULT_SETTINGS);
  const keep = (s: PowerSettings) => {
    setSettings(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
  };
  useEffect(() => {
    if (demo) return;
    let active = true;
    api("/api/power/settings")
      .then((body) => {
        const remote = parseSettings(body.settings);
        if (active && remote) keep(remote);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demo]);
  const save = async (s: PowerSettings) => {
    keep(s);
    if (!demo) await api("/api/power/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
  };
  return { settings, save };
}
