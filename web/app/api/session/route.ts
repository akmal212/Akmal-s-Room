import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, canSign, checkLogin, COOKIE, createToken, envDevices, MAX_AGE, signedIn } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

const session = () => ({ auth: true, devices: envDevices() });

export function GET(request: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ auth: false, devices: [] });
  if (!signedIn(request)) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(session());
}

export async function POST(request: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ auth: false, devices: [] });
  if (!canSign()) return NextResponse.json({ error: "AUTH_SECRET is missing or too short" }, { status: 500 });
  const body = await request.json().catch(() => null);
  if (!checkLogin(String(body?.username ?? ""), String(body?.password ?? ""))) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return NextResponse.json({ error: "Wrong username or password" }, { status: 401 });
  }
  const response = NextResponse.json(session());
  response.cookies.set(COOKIE, createToken(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE });
  return response;
}

export function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(COOKIE);
  return response;
}
