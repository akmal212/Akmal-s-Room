import { NextResponse, type NextRequest } from "next/server";
import { signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // hapus data di sheet bisa lama

const RANGES = ["1h", "6h", "24h", "3d", "7d", "30d"];
const OLD_SCRIPT = "Update the Apps Script (paste the new code, then deploy a new version)";
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Kunci Apps Script tetap di server. */
async function script(request: NextRequest, call: (url: URL, key: string) => Promise<Response>) {
  if (!signedIn(request)) return fail("Sign in to see the history", 401);
  const { SHEETS_URL, SHEETS_KEY } = process.env;
  if (!SHEETS_URL || !SHEETS_KEY) return fail("Google Sheets is not set up yet (SHEETS_URL, SHEETS_KEY)", 503);
  try {
    return await call(new URL(SHEETS_URL), SHEETS_KEY);
  } catch {
    return fail("Google Sheets is not reachable", 502);
  }
}

const scriptError = (err: string) => fail(err === "key" ? "Google Sheets rejected the key" : "Google Sheets returned an error", 502);

/** Riwayat: ?range=24h */
export const GET = (request: NextRequest) =>
  script(request, async (url, key) => {
    const range = request.nextUrl.searchParams.get("range") ?? "";
    url.searchParams.set("key", key);
    url.searchParams.set("range", RANGES.includes(range) ? range : "24h");
    const data = await (await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30000) })).json();
    if (!data.ok) return scriptError(data.err);
    if (!data.power) return fail(OLD_SCRIPT, 502);
    const { power, energy, total, avg, peak, daily } = data;
    return NextResponse.json({ power, energy, total, avg, peak, daily });
  });

/** Hapus data: {from, to, dryRun} */
export const DELETE = (request: NextRequest) =>
  script(request, async (url, key) => {
    const body = await request.json().catch(() => null);
    const { from, to } = body ?? {};
    if (!isDate(from) || !isDate(to) || from > to) return fail("Choose a valid date range", 400);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, action: "delete", from, to, dryRun: body.dryRun !== false }),
      cache: "no-store",
      signal: AbortSignal.timeout(55000),
    });
    const data = await response.json();
    // script lama menganggap ini baris catatan biasa dan menjawab "data"
    if (!data.ok) return data.err === "data" ? fail(OLD_SCRIPT, 502) : scriptError(data.err);
    return NextResponse.json({ rows: data.rows, days: data.days, first: data.first, last: data.last });
  });
