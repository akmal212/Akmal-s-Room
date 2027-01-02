import type { MqttClient } from "mqtt";
import { recordActivity } from "./activity";
import { demo } from "./demo";
import { devices, getConfig, type DeviceType } from "./config";
import { handleEvent, resetEvents } from "./events";
import { liveAt, notify, receiveTopic, resetStore, topic } from "./store";
import { toast } from "./toast";

export type Connection = "off" | "connecting" | "on" | "demo";

let client: MqttClient | null = null;
let status: Connection = "off";
let attempt = 0;
export const connection = () => status;

/* Setelah tersambung, beri waktu pesan retained datang sebelum perangkat yang diam dianggap offline. */
let settled = false;
let settleTimer: ReturnType<typeof setTimeout>;
export const isSettled = () => settled;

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

/* Kalau data retained belum ada padahal ESP online, minta dikirim ulang (maks 1x per 15 dtk). */
const NEEDED: Partial<Record<DeviceType, [keys: string[], cmd: string]>> = {
  lamp: [["led/sched/state", "wol/devices"], "/sync"],
  power: [["info"], "/status"],
};
const syncAt: Record<string, number> = {};
/* "offline" yang tersimpan di broker bisa basi: tanyai perangkatnya, yang hidup langsung menjawab. */
const probedAt: Record<string, number> = {};
function probe(id: string) {
  if (getConfig().demo || topic(id, "availability") !== "offline" || liveAt(id, "availability")) return;
  if (Date.now() - (probedAt[id] ?? 0) < 15000) return;
  probedAt[id] = Date.now();
  publish(id, "cmd", "/status");
}

function ensureSync(id: string) {
  const type = devices().find((d) => d.id === id)?.type;
  const needed = type && NEEDED[type];
  if (getConfig().demo || !needed || topic(id, "availability") !== "online") return;
  const [keys, cmd] = needed;
  const missing = () => keys.some((k) => topic(id, k) === undefined);
  if (!missing() || Date.now() - (syncAt[id] ?? 0) < 15000) return;
  syncAt[id] = Date.now();
  setTimeout(() => missing() && publish(id, "cmd", cmd), 1500);
}

function receive(id: string, key: string, payload: string, retained = false) {
  recordActivity(id, key, payload);
  if (hold[id] > Date.now() && HOLD_KEYS.test(key)) return;
  receiveTopic(id, key, payload, retained);
  handleEvent(id, key, payload);
  ensureSync(id);
  probe(id);
}

function close() {
  const old = client;
  client = null; // dilepas dulu supaya event dari koneksi lama diabaikan
  old?.end(true);
}

export async function connect() {
  attempt++;
  close();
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
  await open();
}

async function open() {
  const mine = ++attempt;
  close();
  setStatus("connecting");
  const cfg = getConfig();
  const mqtt = (await import("mqtt")).default;
  if (mine !== attempt) return;
  let next: MqttClient;
  try {
    next = mqtt.connect(cfg.broker, {
      clientId: "web-" + Math.random().toString(16).slice(2, 10),
      reconnectPeriod: 3000,
      connectTimeout: 8000,
      keepalive: 20,
      clean: true,
    });
  } catch {
    toast("Invalid broker address");
    return setStatus("off");
  }
  client = next;
  const current = () => next === client;
  next.on("connect", () => {
    if (!current()) return;
    devices().forEach((d) => next.subscribe(`home/${d.id}/#`));
    settled = false;
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settled = true;
      notify();
    }, 10_000); // broker publik kadang baru mengirim data setelah 6 dtk lebih
    setStatus("on");
  });
  next.on("reconnect", () => current() && setStatus("connecting"));
  next.on("close", () => current() && setStatus("off"));
  next.on("error", () => {}); // "close" menyusul, mqtt.js mencoba lagi sendiri
  next.on("message", (path, body, packet) => {
    if (!current()) return;
    const m = /^home\/([^/]+)\/(.+)$/.exec(path);
    if (m) receive(m[1], m[2], body.toString(), packet.retain);
  });
}

/* Browser HP membekukan tab di belakang dan koneksinya sering mati diam-diam: sambung ulang saat kembali. */
export function watchResume() {
  let hiddenAt = 0;
  const resume = (force: boolean) => {
    if (client && (force || !client.connected)) open();
  };
  const onVisibility = () => {
    if (document.hidden) hiddenAt = Date.now();
    else resume(hiddenAt > 0 && Date.now() - hiddenAt > getConfig().resume * 1000);
  };
  const onOnline = () => resume(true);
  document.addEventListener("visibilitychange", onVisibility);
  addEventListener("online", onOnline);
  return () => {
    document.removeEventListener("visibilitychange", onVisibility);
    removeEventListener("online", onOnline);
  };
}
