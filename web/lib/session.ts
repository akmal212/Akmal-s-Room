// Sesi login di browser. Daftar perangkat dari server menimpa daftar lokal.
import { getConfig, saveConfig, type Device } from "./config";
import { connect } from "./mqtt";
import { notify } from "./store";

export type Session = "checking" | "open" | "in" | "out" | "guest";

let session: Session = "checking";
export const getSession = () => session;

const set = (next: Session) => {
  session = next;
  notify();
};

function apply(data: { auth: boolean; guest?: boolean; devices: Device[] }) {
  if (data.guest) {
    const stored = getConfig().managed;
    if (stored) saveConfig({ managed: false, devices: [] });
    session = "guest";
    return stored; // true = sambungan lama harus diputus
  }
  const managed = data.auth && data.devices.length > 0;
  const changed = managed && JSON.stringify(data.devices) !== JSON.stringify(getConfig().devices);
  saveConfig(managed ? { managed, devices: data.devices } : { managed });
  session = data.auth ? "in" : "open";
  return changed;
}

function forget() {
  if (getConfig().managed) saveConfig({ managed: false, devices: [] });
  session = "out";
  connect();
}

/** Dipanggil sekali saat web dibuka. Perangkat tersimpan sudah tersambung duluan. */
export async function checkSession() {
  const stored = getConfig().managed;
  if (!stored) set("checking");
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (response.status === 401) return forget();
    if (!response.ok) throw new Error();
    if (apply(await response.json()) || !stored) connect();
    notify();
  } catch {
    // server tidak terjangkau: pakai yang tersimpan
    if (!stored) {
      set("open");
      connect();
    }
  }
}

/** Mengembalikan pesan galat, atau string kosong kalau berhasil. */
export async function login(username: string, password: string) {
  try {
    const response = await fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
    const data = await response.json();
    if (!response.ok) return String(data.error ?? "Sign in failed");
    apply(data);
    connect();
    notify();
    return "";
  } catch {
    return "Can't reach the server";
  }
}

export async function logout() {
  await fetch("/api/session", { method: "DELETE" });
  forget();
  await checkSession(); // kalau password dimatikan, jadi tamu
}
