// Pintu masuk halaman print di ThinkPad (Node-RED): yang boleh masuk dibawa ke sana dengan tiket.
// Tiket = "<berlaku sampai, ms>.<jam sesi>.<HMAC-SHA256(PRINT_KEY, 'print\n<ms>\n<jam>\n<back>'), base64url>"
// dan back = alamat web ini, untuk tombol Home di sana. Flow Node-RED memeriksanya.
import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, signedIn } from "@/lib/server/auth";
import { adminFetch, printEnv, readPrintSettings, sign } from "@/lib/server/print";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const owner = signedIn(request);
  const settings = await readPrintSettings();
  if (!owner && (!authEnabled() || settings.requirePassword)) return NextResponse.redirect(new URL("/", request.url));

  const env = printEnv();
  if (!env) return NextResponse.json({ error: "Printing is not set up. Check PRINT_URL and PRINT_KEY." }, { status: 503 });

  // server rumah mati: tampilkan halaman sendiri, bukan halaman error Cloudflare
  const reachable = await adminFetch(env, "?ping=1", {}, 4000).then((r) => r.status < 500, () => false);
  if (!reachable) return NextResponse.redirect(new URL("/print", request.url));

  const expires = Date.now() + settings.linkMinutes * 60_000;
  const back = request.nextUrl.origin;
  const url = new URL("/print", env.base);
  url.searchParams.set("ticket", `${expires}.${settings.sessionHours}.${sign(env.key, `print\n${expires}\n${settings.sessionHours}\n${back}`)}`);
  url.searchParams.set("back", back);
  const response = NextResponse.redirect(url);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
