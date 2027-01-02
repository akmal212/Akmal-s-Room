// Setelan print di Vercel Blob, dan hubungan server ke server dengan Node-RED di ThinkPad.
import { createHmac } from "node:crypto";
import { head, put } from "@vercel/blob";
import { DEFAULT_PRINT_SETTINGS, parsePrintSettings, type PrintSettings } from "@/lib/print-settings";

const PATH = "settings/print.json";

/** Gagal baca (belum disimpan, Blob bermasalah) = bawaan, jadi password tetap wajib. */
export async function readPrintSettings(): Promise<PrintSettings> {
  try {
    const blob = await head(PATH);
    // uploadedAt di URL supaya salinan lama di CDN tidak terpakai
    const response = await fetch(`${blob.url}?v=${new Date(blob.uploadedAt).getTime()}`, { cache: "no-store" });
    return (response.ok && parsePrintSettings(await response.json())) || DEFAULT_PRINT_SETTINGS;
  } catch {
    return DEFAULT_PRINT_SETTINGS;
  }
}

export const writePrintSettings = (settings: PrintSettings) =>
  put(PATH, JSON.stringify(settings), { access: "public", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 });

/** null kalau PRINT_URL atau PRINT_KEY belum diisi. */
export function printEnv() {
  const base = process.env.PRINT_URL ?? "";
  const key = process.env.PRINT_KEY ?? "";
  return URL.canParse(base) && key.length >= 16 ? { base, key } : null;
}

export const sign = (key: string, text: string) => createHmac("sha256", key).update(text).digest("base64url");

/** Panggilan ke /print/admin. Melempar kalau server tidak terjangkau. */
export function adminFetch(env: { base: string; key: string }, query = "", init: RequestInit = {}, timeout = 8000) {
  const expires = Date.now() + 60_000;
  return fetch(new URL(`/print/admin${query}`, env.base), {
    ...init,
    headers: { ...init.headers, "x-print-auth": `${expires}.${sign(env.key, `admin\n${expires}`)}` },
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(timeout),
  });
}
