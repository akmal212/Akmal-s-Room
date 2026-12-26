// Mode update firmware: perangkat membuka halamannya sendiri di jaringan lokal dan tampak offline selama itu.
import { publish } from "./mqtt";
import { notify } from "./store";
import { toast } from "./toast";

const MINUTES = 10; // sama dengan OTA_MS di firmware
const REPLY_MS = 6000;
const updating: Record<string, { ip: string; until: number }> = {};
const waiting: Record<string, ReturnType<typeof setTimeout>> = {};

export function updateOf(id: string) {
  const u = updating[id];
  return u && u.until > Date.now() ? { url: `http://${u.ip}/update`, minutes: Math.ceil((u.until - Date.now()) / 60000) } : null;
}

export const updateRequested = (id: string) => id in waiting;

export function requestUpdate(id: string) {
  publish(id, "cmd", "/ota");
  waiting[id] = setTimeout(() => {
    stopWaiting(id);
    toast("No reply. The firmware on this device may not support updates yet");
  }, REPLY_MS);
  notify();
}

function stopWaiting(id: string) {
  clearTimeout(waiting[id]);
  delete waiting[id];
  notify();
}

export function updateResult(id: string, r: { ok?: boolean; ip?: string }) {
  const asked = updateRequested(id);
  if (asked) stopWaiting(id);
  // alamat dari broker publik: hanya terima bentuk IP jaringan lokal
  if (r.ok && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3})+$/.test(r.ip ?? "")) updating[id] = { ip: r.ip!, until: Date.now() + MINUTES * 60000 };
  else if (asked) toast("The firmware on this device does not support updates yet");
}

export const endUpdate = (id: string) => void delete updating[id];

export function resetUpdates() {
  Object.values(waiting).forEach(clearTimeout);
  Object.keys(waiting).forEach((k) => delete waiting[k]);
}
