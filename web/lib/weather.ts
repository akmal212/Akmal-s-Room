import { useEffect, useState } from "react";
import { getConfig } from "./config";

export type Weather = { temp: number; feels: number; humidity: number; wind: number; rain: number; high: number; label: string; kind: string; night: boolean };

function describe(c: number): [string, string] {
  if (c === 0) return ["Clear", "sun"];
  if (c === 1) return ["Mostly clear", "cs"];
  if (c === 2) return ["Partly cloudy", "cs"];
  if (c === 45 || c === 48) return ["Foggy", "cloud"];
  if (c >= 51 && c <= 57) return ["Drizzle", "rain"];
  if (c >= 61 && c <= 67) return ["Rain", "rain"];
  if (c >= 80 && c <= 82) return ["Showers", "rain"];
  if (c >= 95) return ["Thunderstorm", "storm"];
  return ["Cloudy", "cloud"];
}

const SAMPLE: Weather = { temp: 31, feels: 35, humidity: 68, wind: 12, rain: 20, high: 33, label: "Partly cloudy", kind: "cs", night: false };
const FRESH = 15 * 60000;
let cache: { key: string; at: number; data: Weather } | null = null;

export function useWeather() {
  const { demo, wx } = getConfig();
  const key = `${wx.lat},${wx.lon}`;
  const [, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (demo) return;
    const load = (force: boolean) => {
      if (!force && cache?.key === key && Date.now() - cache.at < FRESH) return;
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${wx.lat}&longitude=${wx.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=temperature_2m_max,precipitation_probability_max&timezone=auto&forecast_days=1`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then(({ current: c, daily: d }) => {
          const [label, kind] = describe(c.weather_code);
          cache = { key, at: Date.now(), data: { temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), humidity: Math.round(c.relative_humidity_2m), wind: Math.round(c.wind_speed_10m), rain: Math.round(d.precipitation_probability_max[0] ?? 0), high: Math.round(d.temperature_2m_max[0]), label, kind, night: !c.is_day } };
          setFailed(false);
          setDone((n) => n + 1);
        })
        .catch(() => setFailed(true));
    };
    load(asked > 0);
    const t = setInterval(() => load(false), 5 * 60000);
    return () => clearInterval(t);
  }, [demo, key, wx.lat, wx.lon, asked]);

  const weather = demo ? SAMPLE : cache?.key === key ? cache.data : null;
  return { weather, failed: !demo && failed, city: wx.name, refresh: () => setAsked((n) => n + 1) };
}
