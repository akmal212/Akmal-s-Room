import { NextResponse, type NextRequest } from "next/server";
import { signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Riwayat dari Google Sheets. Kunci Apps Script tetap di server. */
export async function GET(request: NextRequest) {
  if (!signedIn(request)) return fail("Sign in to see the history", 401);
  const { SHEETS_URL, SHEETS_KEY } = process.env;
  if (!SHEETS_URL || !SHEETS_KEY) return fail("Google Sheets is not set up yet (SHEETS_URL, SHEETS_KEY)", 503);
  try {
    const url = new URL(SHEETS_URL);
    url.searchParams.set("key", SHEETS_KEY);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20000) });
    const data = await response.json();
    if (!data.ok) return fail(data.err === "key" ? "Google Sheets rejected the key" : "Google Sheets returned an error", 502);
    return NextResponse.json({ today: data.today, daily: data.daily });
  } catch {
    return fail("Google Sheets is not reachable", 502);
  }
}
