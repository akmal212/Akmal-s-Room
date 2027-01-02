// Pintu masuk halaman print di ThinkPad (Node-RED): yang sudah login di sini dibawa ke sana dengan tiket.
// Tiket = "<berlaku sampai, ms>.<HMAC-SHA256(PRINT_KEY, 'print\n<ms>'), base64url>". Flow Node-RED memeriksanya.
import { createHmac } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const TICKET_MS = 5 * 60 * 1000;

export function GET(request: NextRequest) {
  if (!signedIn(request)) return NextResponse.redirect(new URL("/", request.url));

  const base = process.env.PRINT_URL ?? "";
  const key = process.env.PRINT_KEY ?? "";
  if (!URL.canParse(base) || key.length < 16) return NextResponse.json({ error: "Printing is not set up. Check PRINT_URL and PRINT_KEY." }, { status: 503 });

  const expires = Date.now() + TICKET_MS;
  const url = new URL("/print", base);
  url.searchParams.set("ticket", `${expires}.${createHmac("sha256", key).update(`print\n${expires}`).digest("base64url")}`);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
