import { connection, isSettled } from "../mqtt";
import { updateOf } from "../ota";
import { json, liveAt, receivedAt, topic } from "../store";

export type Info = { type?: string; name?: string; fw?: string; ip?: string; rssi?: number; reset?: string; uptime_s?: number; ts?: number };

const linked = () => connection() === "on" || connection() === "demo";
/* Catatan availability "offline" di broker publik kadang basi padahal perangkatnya hidup. Kabar langsung dari
   perangkat sesudahnya (info berkala, atau balasan /status) berarti online. Kalau perangkat putus, Last Will
   "offline" datang belakangan dan menang lagi. */
function beating(id: string) {
  const said = liveAt(id, "availability"); // 0 = belum ada kabar langsung sejak tersambung
  if (Math.max(liveAt(id, "info"), liveAt(id, "status")) > said) return true;
  // baru dibuka: belum ada kabar langsung, pakai cap waktu info yang tersimpan (di bawah jeda Last Will ~90 dtk)
  const ts = infoOf(id).ts;
  return !said && !!ts && Date.now() / 1000 - ts < 75;
}
export const isOnline = (id: string) => linked() && (topic(id, "availability") === "online" || beating(id));
/** Status perangkat belum diketahui: web belum tersambung, atau datanya belum datang. */
export const isPending = (id: string) => !linked() || (connection() === "on" && !isSettled() && topic(id, "availability") === undefined);
export const offlineLabel = (id: string) => (updateOf(id) ? "Update mode" : isPending(id) ? "Connecting…" : "Offline");
export const infoOf = (id: string) => json<Info>(id, "info") ?? {};

/** Uptime (detik) yang terus berjalan; null kalau offline supaya tidak menampilkan data basi. */
export function uptimeOf(id: string) {
  const i = infoOf(id);
  if (!isOnline(id) || i.uptime_s == null) return null;
  const age = i.ts ? Date.now() / 1000 - i.ts : -1;
  return i.uptime_s + (age >= 0 && age <= 180 ? age : (Date.now() - receivedAt(id, "info")) / 1000);
}

/** "Last online" dari ts perangkat; null kalau perangkat tidak mengirim ts. */
export function lastSeen(id: string) {
  const ts = Math.max(json<{ ts?: number }>(id, "status")?.ts ?? 0, infoOf(id).ts ?? 0);
  if (!ts) return null;
  return new Date(ts * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
