"use client";
import { useEffect, useState } from "react";
import { getConfig } from "../config";
import { pad } from "../format";
import { publish } from "../mqtt";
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

/** Balasan Apps Script: today = [jam, watt], daily = [tanggal, kWh, watt tertinggi]. */
type History = { today: [string, number][]; daily: [string, number, number][] };

const SLOT = 10; // menit per titik grafik; data datang tiap 5 menit
const DAYS = 30;
const REFRESH_MS = 5 * 60000;
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function demoHistory(): History {
  const now = new Date();
  const today: History["today"] = [];
  for (let m = 0; m <= now.getHours() * 60 + now.getMinutes(); m += 5) {
    const watts = 90 + 60 * Math.sin(m / 230) ** 2 + (m > 1020 ? 320 : 0) + (m % 45 < 15 ? 70 : 0);
    today.push([`${pad(Math.floor(m / 60))}:${pad(m % 60)}`, Math.round(watts)]);
  }
  const daily = Array.from({ length: 14 }, (_, i): [string, number, number] => {
    const kwh = 4.2 + 1.6 * Math.sin(i * 1.7) + (i % 7 > 4 ? 1.2 : 0);
    return [dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13 + i)), Math.round(kwh * 100) / 100, 545 + ((i * 37) % 90)];
  });
  return { today, daily };
}

/** Rata-rata per 10 menit; jam tanpa data dibiarkan kosong supaya terlihat di grafik. */
function todayPoints(rows: History["today"]): Point[] {
  const sums = Array.from({ length: 1440 / SLOT }, () => ({ sum: 0, n: 0 }));
  rows.forEach(([time, watts]) => {
    const [h, m] = time.split(":").map(Number);
    const slot = sums[Math.floor((h * 60 + m) / SLOT)];
    if (!slot || !Number.isFinite(watts)) return;
    slot.sum += watts;
    slot.n++;
  });
  return sums.map(({ sum, n }, i) => ({ x: `${pad(Math.floor((i * SLOT) / 60))}:${pad((i * SLOT) % 60)}`, y: n ? Math.round(sum / n) : null }));
}

function dailyPoints(rows: History["daily"]): Point[] {
  const byDay = new Map(rows.map(([date, kwh]) => [date, kwh]));
  const now = new Date();
  const days = Array.from({ length: DAYS }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS + 1 + i));
  const first = days.findIndex((d) => byDay.has(dayKey(d)));
  return (first < 0 ? [] : days.slice(first)).map((d) => ({ x: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), y: byDay.get(dayKey(d)) ?? null }));
}

const summarize = ({ today, daily }: History) => {
  const now = dayKey(new Date());
  const row = daily.find(([date]) => date === now);
  return {
    today: todayPoints(today),
    daily: dailyPoints(daily),
    kwhToday: row?.[1],
    peakToday: row?.[2],
    kwhMonth: daily.reduce((sum, [date, kwh]) => (date.startsWith(now.slice(0, 7)) ? sum + kwh : sum), 0),
  };
};

export function useHistory() {
  const { demo } = getConfig();
  const [history, setHistory] = useState<ReturnType<typeof summarize> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        let data: History;
        if (demo) data = demoHistory();
        else {
          const response = await fetch("/api/power", { cache: "no-store" });
          const body = await response.json();
          if (!response.ok) throw new Error(body.error);
          data = body;
        }
        if (!active) return;
        setHistory(summarize(data));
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
  }, [demo]);
  return { history, error };
}
