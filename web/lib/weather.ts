import { useEffect, useState } from "react";
import { getConfig } from "./config";

export type Hour = { time: string; temp: number; rain: number; kind: string; night: boolean };
export type Day = { date: string; min: number; max: number; rain: number; label: string; kind: string };
export type Weather = {
  temp: number; feels: number; humidity: number; wind: number; windDir: string; gust: number; pressure: number; cloud: number; uv: number;
  rain: number; rainMm: number; high: number; low: number; uvMax: number; sunrise: string; sunset: string;
  label: string; kind: string; night: boolean; at: number; hours: Hour[]; days: Day[];
};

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

export const uvLevel = (v: number) => (v < 3 ? "Low" : v < 6 ? "Moderate" : v < 8 ? "High" : v < 11 ? "Very high" : "Extreme");
export const dayName = (date: string, index: number) => (index === 0 ? "Today" : new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short" }));

/* Jam dari open-meteo sudah waktu lokal kota ("2026-01-01T14:00"), jadi cukup dipotong. */
const clock = (iso: string) => iso.slice(11, 16);
const compass = (deg: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];

type Api = {
  current: Record<"temperature_2m" | "apparent_temperature" | "relative_humidity_2m" | "weather_code" | "wind_speed_10m" | "wind_direction_10m" | "wind_gusts_10m" | "pressure_msl" | "cloud_cover" | "uv_index" | "is_day", number>;
  hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; weather_code: number[]; is_day: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[]; precipitation_sum: (number | null)[]; uv_index_max: (number | null)[]; sunrise: string[]; sunset: string[] };
};

const URL_PARTS = [
  "current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover,uv_index,is_day",
  "hourly=temperature_2m,precipitation_probability,weather_code,is_day",
  "daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset",
  "timezone=auto&forecast_days=7&forecast_hours=24",
].join("&");

function parse({ current: c, hourly: h, daily: d }: Api): Weather {
  const [label, kind] = describe(c.weather_code);
  return {
    temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), humidity: Math.round(c.relative_humidity_2m),
    wind: Math.round(c.wind_speed_10m), windDir: compass(c.wind_direction_10m), gust: Math.round(c.wind_gusts_10m),
    pressure: Math.round(c.pressure_msl), cloud: Math.round(c.cloud_cover), uv: Math.round(c.uv_index),
    rain: Math.round(d.precipitation_probability_max[0] ?? 0), rainMm: d.precipitation_sum[0] ?? 0,
    high: Math.round(d.temperature_2m_max[0]), low: Math.round(d.temperature_2m_min[0]), uvMax: Math.round(d.uv_index_max[0] ?? 0),
    sunrise: clock(d.sunrise[0]), sunset: clock(d.sunset[0]),
    label, kind, night: !c.is_day, at: Date.now(),
    hours: h.time.map((t, i) => ({ time: clock(t), temp: Math.round(h.temperature_2m[i]), rain: Math.round(h.precipitation_probability[i] ?? 0), kind: describe(h.weather_code[i])[1], night: !h.is_day[i] })),
    days: d.time.map((date, i) => {
      const [dayLabel, dayKind] = describe(d.weather_code[i]);
      return { date, min: Math.round(d.temperature_2m_min[i]), max: Math.round(d.temperature_2m_max[i]), rain: Math.round(d.precipitation_probability_max[i] ?? 0), label: dayLabel, kind: dayKind };
    }),
  };
}

const SAMPLE: Weather = {
  temp: 31, feels: 35, humidity: 68, wind: 12, windDir: "NE", gust: 21, pressure: 1010, cloud: 40, uv: 6,
  rain: 20, rainMm: 1.2, high: 33, low: 25, uvMax: 9, sunrise: "05:23", sunset: "17:55",
  label: "Partly cloudy", kind: "cs", night: false, at: 0,
  hours: [31, 32, 32, 31, 30, 29, 28, 27, 27, 26, 26, 26, 25, 25, 25, 25, 25, 26, 27, 28, 29, 30, 31, 32].map((temp, i) => {
    const hour = (13 + i) % 24;
    return { time: `${String(hour).padStart(2, "0")}:00`, temp, rain: [10, 15, 20, 35, 60, 55, 40, 30, 20, 15, 10, 5][i % 12], kind: i === 4 || i === 5 ? "rain" : "cs", night: hour < 6 || hour >= 18 };
  }),
  days: (
    [[25, 33, 20, "cs", "Partly cloudy"], [25, 31, 70, "rain", "Showers"], [24, 30, 85, "storm", "Thunderstorm"], [25, 32, 30, "cloud", "Cloudy"], [26, 34, 10, "sun", "Clear"], [25, 33, 25, "cs", "Partly cloudy"], [24, 31, 60, "rain", "Rain"]] as const
  ).map(([min, max, rain, kind, label], i) => ({ date: `2026-01-0${i + 1}`, min, max, rain, kind, label })),
};

const FRESH = 15 * 60000;
let cache: { key: string; data: Weather } | null = null;

export function useWeather() {
  const { demo, wx } = getConfig();
  const key = `${wx.lat},${wx.lon}`;
  const [, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (demo) return;
    const load = (force: boolean) => {
      if (!force && cache?.key === key && Date.now() - cache.data.at < FRESH) return;
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${wx.lat}&longitude=${wx.lon}&${URL_PARTS}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((body: Api) => {
          cache = { key, data: parse(body) };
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
