// Riwayat aktivitas: hanya PERUBAHAN keadaan dari pesan MQTT, dicatat selama web terbuka.
import { devices, getConfig } from "./config";
import { codeName } from "./devices/ir";

export type Entry = { at: number; text: string; source?: string; demo?: boolean };
type Change = [thing: string, value: string, text: string, source?: string];
type Payload = { state?: string; power?: string; source?: string; last?: string; code?: string; temp?: number; count?: number; rx?: number };

const KEY = "kamar-log";
const MAX = 20;
const SOURCES: Record<string, string> = { mqtt: "Web", MQTT: "Web", remote: "Remote", timer: "Timer", Button: "Button", IR: "IR remote" };
const NAMES = { lamp: "Light controller", fan: "Fan", ir: "AC controller", window: "Window sensor", power: "Power meter" };

let log: Entry[] | null = null;
let seen: Record<string, string> = {};

export function activityLog(): Entry[] {
  if (!log) {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
      log = Array.isArray(saved) ? saved : [];
    } catch {
      log = [];
    }
  }
  return log!;
}

function store(next: Entry[]) {
  log = next;
  try {
    // entri demo tidak disimpan supaya tidak tercampur dengan yang asli
    localStorage.setItem(KEY, JSON.stringify(next.filter((e) => !e.demo)));
  } catch {}
}

export const clearActivity = () => store([]);

/** Dipanggil tiap sambung ulang: pesan pertama jadi acuan lagi, entri demo dibuang. */
export function resetActivity() {
  seen = {};
  log = activityLog().filter((e) => !e.demo);
}

const power = (thing: string, on: boolean, name: string, source?: string): Change => [thing, on ? "on" : "off", `${name} turned ${on ? "on" : "off"}`, source];

function changes(id: string, key: string, payload: string): Change[] {
  const type = devices().find((d) => d.id === id)?.type;
  if (!type) return [];
  if (key === "availability") return [["link", payload, `${NAMES[type]} ${payload === "online" ? "online" : "offline"}`]];

  const cfg = getConfig();
  if (type === "lamp") {
    if (key === "relay1/state") return [power(key, payload === "ON", cfg.r1)];
    if (key === "relay2/state") return [power(key, payload === "ON", cfg.r2)];
    if (key === "pwm/state") return [power(key, Number(payload) > 0, "Dimmer")];
  }

  let o: Payload;
  try {
    o = JSON.parse(payload) ?? {};
  } catch {
    return [];
  }
  const source = SOURCES[o.source ?? ""];
  if (type === "lamp" && key === "led/state" && o.power) return [power(key, o.power === "ON", "LED strip")];
  if (type === "fan" && key === "status" && o.state) return [power(key, o.state === "ON", "Fan", source)];
  if (type === "window" && key === "status" && (o.state === "OPEN" || o.state === "CLOSED"))
    return [[key, o.state, `Window ${o.state === "OPEN" ? "opened" : "closed"}`]];
  if (type === "ir" && key === "status" && o.last) {
    // hitungan kirim/terima berubah = ada perintah baru; status yang dikirim ulang sama persis
    const seq = `${o.count}:${o.rx}:${o.code}`;
    const text = o.last === "OFF" ? "AC turned off" : o.last === "ON" ? `AC turned on, ${o.temp}°C` : o.last === "RAW" ? `AC: ${codeName(o.code ?? "")}` : "";
    return [[key, seq, text, source]];
  }
  return [];
}

export function recordActivity(id: string, key: string, payload: string) {
  for (const [thing, value, text, source] of changes(id, key, payload)) {
    const k = `${id}/${thing}`;
    const old = seen[k];
    seen[k] = value;
    // pesan pertama (retained) hanya acuan
    if (old === undefined || old === value || !text) continue;
    store([{ at: Date.now(), text, source, ...(getConfig().demo && { demo: true }) }, ...activityLog()].slice(0, MAX));
  }
}
