// State mentah dari MQTT: payload terakhir per perangkat dan topik.
import { useEffect, useState, useSyncExternalStore } from "react";

/* live = waktu terakhir pesan datang langsung dari broker, bukan salinan retained */
type DeviceState = { t: Record<string, string>; at: Record<string, number>; live: Record<string, number> };

let data: Record<string, DeviceState> = {};
let version = 0;
const listeners = new Set<() => void>();

export function notify() {
  version++;
  listeners.forEach((l) => l());
}

/** Dipanggil komponen supaya digambar ulang saat state berubah. */
export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );

const dev = (id: string) => (data[id] ??= { t: {}, at: {}, live: {} });

export const topic = (id: string, k: string): string | undefined => dev(id).t[k];
export const receivedAt = (id: string, k: string) => dev(id).at[k] ?? 0;

export const liveAt = (id: string, k: string) => dev(id).live[k] ?? 0;

export function json<T = Record<string, unknown>>(id: string, k: string): T | null {
  try {
    return JSON.parse(topic(id, k) ?? "") as T;
  } catch {
    return null;
  }
}

function write(id: string, k: string, value: string, retained = false) {
  const d = dev(id);
  d.t[k] = value;
  d.at[k] = Date.now();
  if (!retained) d.live[k] = d.at[k];
}

export function setTopic(id: string, k: string, value: string) {
  write(id, k, value, true); // ubahan lokal, bukan kabar dari perangkat
  notify();
}

/* Pesan MQTT datang beruntun (apalagi saat baru tersambung): cukup gambar ulang sekali per frame. */
let queued = false;
export function receiveTopic(id: string, k: string, value: string, retained = false) {
  write(id, k, value, retained);
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    notify();
  });
}

/** Ubah sebagian objek JSON secara lokal, sebelum balasan perangkat datang. */
export const patchTopic = (id: string, k: string, patch: object) =>
  setTopic(id, k, JSON.stringify({ ...json(id, k), ...patch }));

export function resetStore() {
  data = {};
  notify();
}

/** Detik sejak pesan terakhir diterima. */
export const secondsSince = (id: string, k: string) => Math.max(0, Math.round((Date.now() - receivedAt(id, k)) / 1000));

/** Gambar ulang berkala, hanya untuk komponen yang menampilkan waktu berjalan. */
export function useTick(ms = 1000) {
  const [, setCount] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setCount((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}
