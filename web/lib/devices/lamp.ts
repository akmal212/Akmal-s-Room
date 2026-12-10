import { getConfig } from "../config";
import { publish } from "../mqtt";
import { json, patchTopic, setTopic, topic } from "../store";

type Led = { power?: string; color?: string; brightness?: number; effect?: string; speed?: number; count?: number; active?: number; max?: number; mode?: string };
type Status = { relay1?: string; relay2?: string; pwm?: number; pwm_saved?: number; led?: Led; on_time?: string; off_time?: string; on_time2?: string; off_time2?: string };

export function lampOf(id: string) {
  const st = json<Status>(id, "status") ?? {};
  const led = { ...st.led, ...json<Led>(id, "led/state") };
  return {
    r1: (topic(id, "relay1/state") ?? st.relay1) === "ON",
    r2: (topic(id, "relay2/state") ?? st.relay2) === "ON",
    pwm: Number(topic(id, "pwm/state") ?? st.pwm ?? 0),
    saved: Number(topic(id, "pwm/saved") ?? st.pwm_saved ?? 0),
    led: {
      on: led.power === "ON",
      color: led.color ?? "#FFFFFF",
      brightness: led.brightness ?? 50,
      effect: led.effect ?? "solid",
      speed: led.speed ?? 50,
      count: led.count ?? 0,
      active: led.active ?? 0,
      max: led.max ?? 60,
      mode: led.mode ?? "normal",
    },
    /** [nyala1, mati1, nyala2, mati2] */
    schedule: [st.on_time, st.off_time, st.on_time2, st.off_time2].map((t) => (t ?? "").slice(0, 5)),
  };
}

export function setRelay(id: string, n: 1 | 2, on: boolean) {
  const v = on ? "ON" : "OFF";
  publish(id, `relay${n}/set`, v);
  setTopic(id, `relay${n}/state`, v);
}

export function setDimmerLocal(id: string, value: number) {
  setTopic(id, "pwm/state", String(value));
}

export function setDimmer(id: string, value: number) {
  publish(id, "pwm/set", value);
  setDimmerLocal(id, value);
}

export const toggleDimmer = (id: string) => {
  const L = lampOf(id);
  setDimmer(id, L.pwm ? 0 : L.saved || 70);
};

export function setLed(id: string, on: boolean) {
  publish(id, "led/power", on ? "ON" : "OFF");
  patchTopic(id, "led/state", { power: on ? "ON" : "OFF" });
}

export function saveSchedule(id: string, [on1, off1, on2, off2]: string[]) {
  publish(id, "cmd", { cmd: "/ubah-jadwal", on_time: on1, off_time: off1 });
  setTimeout(() => publish(id, "cmd", { cmd: "/ubah-jadwal2", on_time2: on2, off_time2: off2 }), 400);
  patchTopic(id, "status", { on_time: on1, off_time: off1, on_time2: on2, off_time2: off2 });
}

export const EFFECTS: Record<string, string> = { solid: "Solid", breathe: "Breathe", rainbow: "Rainbow", rainbow_chase: "Rainbow chase", color_wipe: "Color wipe", theater_chase: "Theater chase", comet: "Comet", scanner: "Scanner", twinkle: "Twinkle", confetti: "Confetti", fire: "Fire", running: "Running", blink: "Blink" };

export type LedAction = { power?: string; color?: string; brightness?: number; effect?: string; speed?: number };

export function changeLed(id: string, action: LedAction) {
  publish(id, "led/set", action);
  patchTopic(id, "led/state", action);
}

export function stepLedCount(id: string, key: "count" | "active", delta: number) {
  const { led } = lampOf(id);
  const max = key === "count" ? led.max : led.count || led.max;
  const next = Math.min(max, Math.max(1, led[key] + delta));
  publish(id, "led/" + key, next);
  patchTopic(id, "led/state", { [key]: next });
}

/* Jadwal LED: d = bit hari (bit0 Minggu ... bit6 Sabtu). Field yang tidak ada = "dibiarkan". */
export type LedSchedule = { id?: number; en: number; d: number; t: string; p?: string; c?: string; b?: number; fx?: string; sp?: number };

/** Daftar "ganti semua" di ESP, jadi edit dikunci selama daftar dari ESP belum diterima (protokol v3). */
export const schedulesReady = (id: string) => getConfig().demo || topic(id, "led/sched/state") !== undefined;

export function schedulesOf(id: string) {
  const list = json<LedSchedule[]>(id, "led/sched/state");
  return Array.isArray(list) ? list : [];
}

export function saveSchedules(id: string, list: LedSchedule[]) {
  const clean = list.map((item) => ({ ...item, id: undefined })); // id tidak dikirim ke ESP
  publish(id, "led/sched/set", clean);
  setTopic(id, "led/sched/state", JSON.stringify(clean.map((item, i) => ({ ...item, id: i }))));
}
