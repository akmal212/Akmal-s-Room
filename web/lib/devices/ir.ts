// AC Midea lewat IR (protokol COOLIX 24-bit). Susunan bit mengikuti ir_Coolix.h dari IRremoteESP8266:
//   0xB2 | kipas(3 bit) + 11111 | suhu(4 bit) + mode(2 bit) + 00
import { publish } from "../mqtt";
import { json, notify, patchTopic, receivedAt } from "../store";

export const AC_MIN = 17;
export const AC_MAX = 30;
/** Suhu yang dihafal firmware: timer NYALA di ESP hanya bisa ini (mode Auto). */
export const AC_PRESETS = [20, 21, 22];

export type AcMode = "auto" | "cool" | "dry" | "heat" | "fan";
export type AcFan = "auto" | "low" | "med" | "high";
export type AcSetting = { mode: AcMode; temp: number; fan: AcFan };

export const MODES: readonly (readonly [AcMode, string])[] = [["auto", "Auto"], ["cool", "Cool"], ["dry", "Dry"], ["heat", "Heat"], ["fan", "Fan"]];
export const FANS: readonly (readonly [AcFan, string])[] = [["auto", "Auto"], ["low", "Low"], ["med", "Med"], ["high", "High"]];
/** Tombol khusus: kodenya tetap dan tidak membawa status (IR satu arah). flag = tombol bolak-balik, steps = hitungan geser. */
export const KEYS = [
  { code: "B26BE0", label: "Swing", flag: "swing" },
  { code: "B20FE0", label: "Air direction", flag: "steps" },
  { code: "B2E003", label: "Sleep", flag: "sleep" },
  { code: "B5F5A2", label: "Turbo", flag: "turbo" },
  { code: "B5F5A5", label: "LED display", flag: "led" },
] as const;

const MODE_BITS: Record<AcMode, number> = { cool: 0, dry: 1, auto: 2, heat: 3, fan: 1 };
const FAN_BITS: Record<AcFan, number> = { auto: 5, low: 4, med: 2, high: 1 };
const NIBBLE: Record<number, number> = { 17: 0, 18: 1, 19: 3, 20: 2, 21: 6, 22: 7, 23: 5, 24: 4, 25: 12, 26: 13, 27: 9, 28: 8, 29: 10, 30: 11 };
const FAN_ONLY_TEMP = 0xe;

/** Di mode Auto dan Dry kecepatan kipas diatur AC sendiri. */
export const fanLocked = (mode: AcMode) => mode === "auto" || mode === "dry";
export const modeLabel = (mode: AcMode) => MODES.find(([k]) => k === mode)![1];
export const fanLabel = (fan: AcFan) => FANS.find(([k]) => k === fan)![1];

export function encodeAc({ mode, temp, fan }: AcSetting) {
  const speed = fanLocked(mode) ? 0 : FAN_BITS[fan];
  const degrees = mode === "fan" ? FAN_ONLY_TEMP : NIBBLE[temp];
  const code = 0xb20000 | (((speed << 5) | 0x1f) << 8) | (degrees << 4) | (MODE_BITS[mode] << 2);
  return code.toString(16).toUpperCase();
}

/** Baca kode status. Null kalau bukan kode status (mati atau tombol khusus). */
export function decodeAc(hex: string): Partial<AcSetting> | null {
  const n = parseInt(hex, 16);
  const high = (n >> 8) & 0xff, low = n & 0xff;
  if (n >>> 16 !== 0xb2 || (high & 0x1f) !== 0x1f || low & 3) return null;
  const speed = high >> 5, degrees = low >> 4, bits = (low >> 2) & 3;
  const fan = FANS.find(([k]) => FAN_BITS[k] === speed)?.[0];
  if (speed && !fan) return null;
  if (degrees === FAN_ONLY_TEMP) return bits === 1 ? { mode: "fan", ...(fan && { fan }) } : null;
  const temp = Object.keys(NIBBLE).map(Number).find((t) => NIBBLE[t] === degrees);
  if (temp === undefined) return null;
  const mode = MODES.find(([k]) => k !== "fan" && MODE_BITS[k] === bits)![0];
  return { mode, temp, ...(fan && { fan }) };
}

/** Nama tombol untuk pesan, bukan kode hex. */
export function codeName(code: string) {
  const key = KEYS.find((k) => k.code === code.toUpperCase());
  if (key) return key.label;
  const s = decodeAc(code);
  if (!s) return `Code ${code}`;
  return [modeLabel(s.mode!), s.temp && `${s.temp}°C`, s.fan && `fan ${fanLabel(s.fan)}`].filter(Boolean).join(" · ");
}

/* Disimpan di browser: AC tidak melapor balik, jadi keadaan tombol khusus dihitung dari kode yang lewat. */
type Extras = { swing: boolean; sleep: boolean; turbo: boolean; led: boolean; steps: number };
export type Flag = keyof Extras;
type Memory = AcSetting & Extras & { on: boolean; seq: string };
/** Keadaan AC setelah baru dinyalakan. */
const EXTRAS: Extras = { swing: false, sleep: false, turbo: false, led: true, steps: 0 };
const DEFAULT: Memory = { on: false, mode: "auto", temp: 20, fan: "auto", seq: "", ...EXTRAS };
const cache: Record<string, Memory> = {};
const key = (id: string) => "kamar-ac-" + id;

function recall(id: string): Memory {
  if (!cache[id]) {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(key(id)) ?? "{}");
    } catch {}
    cache[id] = { ...DEFAULT, ...saved };
  }
  return cache[id];
}

export function rememberAc(id: string, patch: Partial<Memory>) {
  const old = recall(id);
  // Mati mengembalikan semuanya; ganti mode membatalkan Sleep dan Turbo.
  const reset = patch.on === false ? EXTRAS : patch.mode && patch.mode !== old.mode ? { sleep: false, turbo: false } : {};
  cache[id] = { ...old, ...reset, ...patch };
  try {
    localStorage.setItem(key(id), JSON.stringify(cache[id]));
  } catch {}
}

/** Balik satu catatan tanpa mengirim apa pun (untuk menyamakan dengan AC asli). */
export function flipAc(id: string, flag: Flag) {
  const m = recall(id);
  rememberAc(id, flag === "steps" ? { steps: 0 } : { [flag]: !m[flag] });
  notify();
}

type Status = { last?: string; code?: string; temp?: number; source?: string; count?: number; rx?: number; timer_on?: { left_s: number; temp?: number }; timer_off?: { left_s: number } };

/** Dipanggil tiap status masuk (dari web, remote asli, atau timer). */
export function learnAc(id: string, st: Status) {
  // Status yang sama dikirim ulang berkala; tombol hanya boleh dihitung sekali.
  const seq = `${st.count}:${st.rx}:${st.code}`;
  const fresh = seq !== recall(id).seq;
  if (fresh) rememberAc(id, { seq });
  const key = st.last === "RAW" ? KEYS.find((k) => k.code === st.code?.toUpperCase()) : undefined;
  if (key) {
    const m = recall(id);
    if (fresh && m.on) rememberAc(id, key.flag === "steps" ? { steps: m.steps + 1 } : { [key.flag]: !m[key.flag] });
    return;
  }
  if (st.last === "OFF") return rememberAc(id, { on: false });
  if (st.last === "ON") return rememberAc(id, { on: true, mode: "auto", ...(st.temp && { temp: st.temp }) });
  const setting = st.last === "RAW" ? decodeAc(st.code ?? "") : null;
  if (setting) rememberAc(id, { on: true, ...setting });
}

export function irOf(id: string) {
  const st = json<Status>(id, "status") ?? {};
  const memory = recall(id);
  // sisa waktu timer dihitung di browser sejak status diterima
  const left = (s: number) => Math.max(0, s - (Date.now() - receivedAt(id, "status")) / 1000);
  return {
    ...memory,
    last: st.last ?? "NONE",
    code: st.code ?? "",
    source: st.source ?? "",
    count: st.count ?? 0,
    rx: st.rx ?? 0,
    timerOn: st.timer_on ? { left: left(st.timer_on.left_s), temp: st.timer_on.temp ?? 0 } : null,
    timerOff: st.timer_off ? { left: left(st.timer_off.left_s) } : null,
  };
}

/** Kirim satu kode COOLIX; tampilan langsung ikut sebelum balasan ESP datang. */
export function acKey(id: string, code: string) {
  publish(id, "cmd", { coolix: code });
  patchTopic(id, "status", { last: "RAW", code, temp: undefined, source: "mqtt" });
}

/** Nyalakan dengan setelan terakhir, atau dengan perubahan yang diberikan. */
export function acOn(id: string, patch: Partial<AcSetting> = {}) {
  rememberAc(id, { ...patch, on: true });
  acKey(id, encodeAc(recall(id)));
}

export function acOff(id: string) {
  rememberAc(id, { on: false });
  publish(id, "cmd", { power: "OFF" });
  patchTopic(id, "status", { last: "OFF", temp: undefined, source: "mqtt" });
  notify();
}
