// Pesan sekali lewat (hasil perintah, temuan scan) yang tidak cukup disimpan sebagai topik terakhir.
import { resetActivity } from "./activity";
import { devices } from "./config";
import { codeName, learnAc } from "./devices/ir";
import { endUpdate, resetUpdates, updateResult } from "./ota";
import { toast } from "./toast";

export type Found = { ip: string; mac: string };
export const found: Record<string, Record<string, Found>> = {};
export const pingNotes: Record<string, { text: string; mismatch?: boolean }> = {};
export const calibration: Record<string, { busy: boolean; result?: { ok: boolean; text: string } }> = {};
const scanState: Record<string, string> = {};

export function resetEvents() {
  resetActivity();
  resetUpdates();
  [found, pingNotes, calibration, scanState].forEach((o) => Object.keys(o).forEach((k) => delete o[k]));
}

const WOL_ERRORS: Record<string, string> = { busy: "ESP32 is busy", wifi: "ESP32 has no WiFi", id: "Unknown ID", mac: "Invalid MAC", ip: "Invalid IP", name: "Name is empty", full: "List is full (max 8)", no_ip: "Computer has no IP", no_target: "Target not found", send: "Failed to send packet" };
const CALIBRATE_ERRORS: Record<string, string> = { nodata: "The sensor reads no distance. Check the sensor and metal plate position.", unstable: "Unstable reading. Close the window fully, then try again.", arg: "Invalid margin (0 to 20 cm)." };

type Result = { ok?: boolean; cmd?: string; err?: string; value?: number; dist?: number; code?: string; action?: string; id?: number; online?: boolean; mismatch?: boolean; seen_mac?: string };

export function handleEvent(id: string, key: string, payload: string) {
  if (key === "availability" && payload === "online") endUpdate(id);
  let o: Result & Found & { state?: string };
  try {
    o = JSON.parse(payload);
  } catch {
    return;
  }
  if (key === "wol/scan/found" && o.mac) (found[id] ??= {})[o.mac.toUpperCase()] = o;
  if (key === "wol/scan/state") {
    if (o.state === "scanning" && scanState[id] !== "scanning") found[id] = {};
    scanState[id] = o.state ?? "";
  }
  if (key === "wol/result") wolResult(id, o);
  const type = devices().find((d) => d.id === id)?.type;
  if (type === "ir" && key === "status") learnAc(id, o);
  if (key !== "result") return;
  if (o.cmd === "ota") return updateResult(id, o);
  if (type === "power") powerResult(o);
  if (type === "window") windowResult(id, o);
  if (type === "ir") irResult(o);
}

function wolResult(id: string, r: Result) {
  if (!r.ok) return toast("Failed: " + (WOL_ERRORS[r.err ?? ""] ?? r.err ?? "unknown"));
  if (r.action === "wake") toast("Magic packet sent");
  if (r.action === "add") toast("Saved");
  if (r.action === "remove") toast("Removed");
  if (r.action === "ping" && r.id != null) {
    const checked = "Checked " + new Date().toTimeString().slice(0, 5);
    // firmware: IP menjawab tapi MAC-nya lain = online:false + mismatch:true
    pingNotes[`${id}/${r.id}`] = r.mismatch
      ? { mismatch: true, text: `Another device answered (${r.seen_mac ?? "unknown MAC"}). Check the IP and MAC.` }
      : { text: r.online ? checked : `No reply · ${checked}` };
  }
}

function windowResult(id: string, r: Result) {
  if (r.cmd === "calibrate") {
    calibration[id] = { busy: false, result: r.ok ? { ok: true, text: `Closed distance ${r.dist} cm, threshold set to ${r.value} cm` } : { ok: false, text: CALIBRATE_ERRORS[r.err ?? ""] ?? `Failed: ${r.err}` } };
  } else if (r.cmd === "threshold") {
    toast(r.ok ? `Threshold on device: ${r.value} cm` : r.err === "arg" ? "Threshold must be 2 to 400 cm" : `Failed: ${r.err}`);
  } else if (r.cmd === "portal" && r.ok) toast("Portal opened. Look for the Jendela-Setup WiFi");
}

function powerResult(r: Result) {
  if (!r.ok && r.cmd === "reset_energy") return toast(r.err === "sensor" ? "The PZEM sensor does not answer" : "The meter did not reset");
  if (!r.ok) return toast("Failed: " + (r.err === "arg" ? "invalid value" : (r.err ?? "unknown")));
  if (r.cmd === "reset_energy") toast("Energy counter reset");
  if (r.cmd === "backlight") toast("Display setting saved");
  if (r.cmd === "portal") toast("Portal opened. Look for the PowerMeter-Setup WiFi");
}

function irResult(r: Result) {
  if (!r.ok) {
    const arg: Record<string, string> = { timer: "Minutes must be 1 to 1440", send: "Invalid hex code", on: "Temperature not supported" };
    return toast("Failed: " + ((r.err === "arg" && arg[r.cmd ?? ""]) || r.err || "unknown"));
  }
  const text: Record<string, string> = { on: `AC turned on ${r.value ?? ""}°C`, off: "AC turned off", send: `${codeName(r.code ?? "")} sent`, timer: r.value ? `Timer set for ${r.value} min` : "", timer_cancel: "Timer cancelled", portal: "Portal opened. Look for the IR-AC-Setup WiFi", reboot: "Device rebooting…" };
  if (text[r.cmd ?? ""]) toast(text[r.cmd ?? ""]);
}
