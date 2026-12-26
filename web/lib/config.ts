// Setelan dan daftar perangkat (localStorage). Nanti diganti database per akun, cukup di file ini.
export type DeviceType = "lamp" | "fan" | "ir" | "window" | "power";
export type Device = { id: string; type: DeviceType };
export type Config = {
  theme: "light" | "dark" | "system";
  room: string;
  name: string;
  broker: string;
  resume: number; // detik ditinggal sebelum sambung ulang saat dibuka lagi
  demo: boolean;
  devices: Device[];
  managed: boolean; // daftar perangkat datang dari server (env var)
  logo: string; // URL logo terpilih, kosong = bawaan
  r1: string;
  r2: string;
  wx: { name: string; lat: number; lon: number };
};

const KEY = "kamar-cfg";
const DEMO_DEVICES: Device[] = [
  { id: "lamp-demo", type: "lamp" },
  { id: "fan-demo", type: "fan" },
  { id: "window-demo", type: "window" },
  { id: "ir-demo", type: "ir" },
  { id: "power-demo", type: "power" },
];

let cfg: Config = {
  theme: "system",
  room: "Akmal's Room",
  name: "Akmal",
  broker: "wss://broker.emqx.io:8084/mqtt",
  resume: 60,
  demo: false,
  devices: [],
  managed: false,
  logo: "",
  r1: "Main light",
  r2: "Light 2",
  wx: { name: "Semarang", lat: -6.9932, lon: 110.4203 },
};

let loaded = false;
export const isLoaded = () => loaded;
export const getConfig = () => cfg;
export const devices = () => (cfg.demo ? DEMO_DEVICES : cfg.devices.filter((d) => d.id));
export const firstOf = (type: DeviceType) => devices().find((d) => d.type === type);

export function loadConfig() {
  try {
    cfg = { ...cfg, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {}
  // nama bawaan lama (Indonesia) ikut diganti; nama buatan sendiri tidak disentuh
  if (cfg.room === "Kamar Akmal") cfg = { ...cfg, room: "Akmal's Room" };
  if (cfg.r1 === "Lampu utama") cfg = { ...cfg, r1: "Main light" };
  if (cfg.r2 === "Lampu 2") cfg = { ...cfg, r2: "Light 2" };
  loaded = true;
}

export function saveConfig(patch: Partial<Config>) {
  cfg = { ...cfg, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {}
}
