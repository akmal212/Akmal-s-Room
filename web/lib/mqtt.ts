import type { MqttClient } from "mqtt";
import { recordActivity } from "./activity";
import { demo } from "./demo";
import { devices, getConfig } from "./config";
import { handleEvent, resetEvents } from "./events";
import { notify, receiveTopic, resetStore, topic } from "./store";
import { toast } from "./toast";

export type Connection = "off" | "connecting" | "on" | "demo";

let client: MqttClient | null = null;
let status: Connection = "off";
let attempt = 0;
export const connection = () => status;

const setStatus = (s: Connection) => {
  status = s;
  notify();
};

/* Saat slider digeser, balasan lama dari ESP datang terlambat dan menarik slider mundur. Abaikan sebentar. */
const hold: Record<string, number> = {};
const HOLD_KEYS = /^(led\/state|pwm\/state|status)$/;
export const holdOn = (id: string) => {
  hold[id] = Date.now() + 2500;
};

const last: Record<string, number> = {};
const timers: Record<string, ReturnType<typeof setTimeout>> = {};
export function throttle(key: string, fn: () => void, done = false, ms = 150) {
  clearTimeout(timers[key]);
  const run = () => {
    last[key] = Date.now();
    fn();
  };
  if (done || Date.now() - (last[key] ?? 0) > ms) run();
  else timers[key] = setTimeout(run, ms);
}

export function publish(id: string, suffix: string, payload: string | number | object) {
  const text = typeof payload === "object" ? JSON.stringify(payload) : String(payload);
  if (getConfig().demo) demo.handle(id, suffix, text);
  else if (client?.connected) client.publish(`home/${id}/${suffix}`, text);
  else toast("Not connected to the broker");
}

/* Protokol v3: kalau daftar retained belum ada padahal ESP online, minta /sync (maks 1x per 15 dtk). */
const syncAt: Record<string, number> = {};
function ensureSync(id: string) {
  const lamp = devices().find((d) => d.id === id)?.type === "lamp";
  if (getConfig().demo || !lamp || topic(id, "availability") !== "online") return;
  const missing = () => topic(id, "led/sched/state") === undefined || topic(id, "wol/devices") === undefined;
  if (!missing() || Date.now() - (syncAt[id] ?? 0) < 15000) return;
  syncAt[id] = Date.now();
  setTimeout(() => missing() && publish(id, "cmd", "/sync"), 1500);
}

function receive(id: string, key: string, payload: string) {
  recordActivity(id, key, payload);
  if (hold[id] > Date.now() && HOLD_KEYS.test(key)) return;
  receiveTopic(id, key, payload);
  handleEvent(id, key, payload);
  ensureSync(id);
}

export async function connect() {
  const mine = ++attempt;
  client?.end(true);
  client = null;
  demo.stop();
  resetStore();
  resetEvents();
  const cfg = getConfig();
  if (cfg.demo) {
    status = "demo";
    demo.start(devices(), receive);
    return;
  }
  if (!devices().length) return setStatus("off");
  setStatus("connecting");
  const mqtt = (await import("mqtt")).default;
  if (mine !== attempt) return;
  try {
    client = mqtt.connect(cfg.broker, {
      clientId: "web-" + Math.random().toString(16).slice(2, 10),
      reconnectPeriod: 3000,
      connectTimeout: 8000,
      clean: true,
    });
  } catch {
    toast("Invalid broker address");
    return setStatus("off");
  }
  client.on("connect", () => {
    devices().forEach((d) => client?.subscribe(`home/${d.id}/#`));
    setStatus("on");
  });
  client.on("reconnect", () => setStatus("connecting"));
  client.on("close", () => setStatus("off"));
  client.on("message", (path, body) => {
    const m = /^home\/([^/]+)\/(.+)$/.exec(path);
    if (m) receive(m[1], m[2], body.toString());
  });
}
