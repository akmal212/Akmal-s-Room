// Tarif dan batas gauge di Vercel Blob. Baca = head() + satu file (simple operation), simpan = put() (advanced).
import { BlobNotFoundError, head, put } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { parseSettings } from "@/lib/power-settings";
import { signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const PATH = "settings/power.json";
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function guard(request: NextRequest, action: () => Promise<Response>) {
  if (!signedIn(request)) return fail("Not signed in", 401);
  try {
    return await action();
  } catch (error) {
    console.error(error);
    return fail("Storage failed. Check that a public Blob store is connected.", 503);
  }
}

export const GET = (request: NextRequest) =>
  guard(request, async () => {
    try {
      const blob = await head(PATH);
      // uploadedAt di URL supaya salinan lama di CDN tidak terpakai
      const response = await fetch(`${blob.url}?v=${new Date(blob.uploadedAt).getTime()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Blob ${response.status}`);
      return NextResponse.json({ settings: parseSettings(await response.json()) });
    } catch (error) {
      if (error instanceof BlobNotFoundError) return NextResponse.json({ settings: null });
      throw error;
    }
  });

export const PUT = (request: NextRequest) =>
  guard(request, async () => {
    const settings = parseSettings(await request.json().catch(() => null));
    if (!settings) return fail("Check the numbers", 400);
    await put(PATH, JSON.stringify(settings), { access: "public", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60 });
    return NextResponse.json({ ok: true });
  });
