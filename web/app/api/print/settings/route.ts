// Card "Printer settings": setelan di Blob, status dan jadwal test print di ThinkPad. Hanya untuk pemilik.
import { NextResponse, type NextRequest } from "next/server";
import { parsePrintSettings, type PrintServer } from "@/lib/print-settings";
import { signedIn } from "@/lib/server/auth";
import { adminFetch, printEnv, readPrintSettings, writePrintSettings } from "@/lib/server/print";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function readServer(): Promise<{ server: PrintServer | null; error: string }> {
  const env = printEnv();
  if (!env) return { server: null, error: "PRINT_URL and PRINT_KEY are not set" };
  try {
    const response = await adminFetch(env, "", {}, 20000);
    if (response.ok) return { server: await response.json(), error: "" };
    if (response.status === 404) return { server: null, error: "Update the Node-RED flow" };
    if (response.status === 401) return { server: null, error: "PRINT_KEY does not match Node-RED" };
  } catch {}
  return { server: null, error: "Node-RED can’t be reached" };
}

export async function GET(request: NextRequest) {
  if (!signedIn(request)) return fail("Not signed in", 401);
  const [settings, server] = await Promise.all([readPrintSettings(), readServer()]);
  return NextResponse.json({ settings, ...server });
}

export async function PUT(request: NextRequest) {
  if (!signedIn(request)) return fail("Not signed in", 401);
  const body = await request.json().catch(() => null);
  const settings = parsePrintSettings(body?.settings);
  if (!settings) return fail("Check the numbers", 400);
  try {
    await writePrintSettings(settings);
  } catch (error) {
    console.error(error);
    return fail("Storage failed. Check that a public Blob store is connected.", 503);
  }
  if (body.schedule) {
    const env = printEnv();
    const response = env && (await adminFetch(env, "", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body.schedule) }).catch(() => null));
    if (!response?.ok) return fail("Saved, but the test print schedule did not reach the print server", 502);
  }
  return NextResponse.json({ ok: true });
}
