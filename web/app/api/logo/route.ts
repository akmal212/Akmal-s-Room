// Logo disimpan di Vercel Blob (folder logo/). list() dan put() memakai kuota, jadi hanya dipanggil dari Settings.
import { del, list, put } from "@vercel/blob";
import { NextResponse, type NextRequest } from "next/server";
import { isLogoUrl } from "@/lib/logo";
import { signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function guard(request: NextRequest, action: () => Promise<Response>) {
  if (!signedIn(request)) return fail("Not signed in", 401);
  try {
    return await action();
  } catch (error) {
    console.error(error);
    return fail("Logo storage failed. Check that a public Blob store is connected.", 503);
  }
}

export const GET = (request: NextRequest) =>
  guard(request, async () => {
    const { blobs } = await list({ prefix: "logo/", limit: 100 });
    return NextResponse.json({ logos: blobs.map((b) => b.url) });
  });

export const POST = (request: NextRequest) =>
  guard(request, async () => {
    const data = Buffer.from(await request.arrayBuffer());
    if (data.length > 1_500_000 || !data.subarray(0, 8).equals(PNG)) return fail("Send a PNG under 1.5 MB", 400);
    const blob = await put("logo/logo.png", data, { access: "public", contentType: "image/png", addRandomSuffix: true });
    return NextResponse.json({ url: blob.url });
  });

export const DELETE = (request: NextRequest) =>
  guard(request, async () => {
    const url = request.nextUrl.searchParams.get("url") ?? "";
    if (!isLogoUrl(url)) return fail("Unknown logo", 400);
    await del(url);
    return NextResponse.json({ ok: true });
  });
