// Satu akun dari env var. Cookie sesi ditandatangani HMAC, tanpa database.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import type { Device, DeviceType } from "@/lib/config";

export const COOKIE = "kamar-session";
export const MAX_AGE = 90 * 24 * 3600;

const env = () => ({
  user: process.env.APP_USERNAME ?? "",
  password: process.env.APP_PASSWORD ?? "",
  secret: process.env.AUTH_SECRET ?? "",
});

/** Tanpa APP_PASSWORD, web berjalan tanpa login. */
export const authEnabled = () => !!env().password;

export const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

// Username dan password ikut ditandatangani: kalau diganti, sesi lama langsung mati.
function sign(expires: number) {
  const { user, password, secret } = env();
  return createHmac("sha256", secret).update(`${expires}\n${user}\n${password}`).digest("base64url");
}

export function checkLogin(user: string, password: string) {
  const e = env();
  const userOk = same(user, e.user);
  const passwordOk = same(password, e.password);
  return userOk && passwordOk;
}

export const canSign = () => env().secret.length >= 16;

export function createToken() {
  const expires = Date.now() + MAX_AGE * 1000;
  return `${expires}.${sign(expires)}`;
}

export function signedIn(request: NextRequest) {
  if (!authEnabled() || !canSign()) return false;
  const [expires, signature] = (request.cookies.get(COOKIE)?.value ?? "").split(".");
  return Number(expires) > Date.now() && !!signature && same(signature, sign(Number(expires)));
}

/** DEVICES="lamp:<id>,fan:<id>" */
export const envDevices = (): Device[] =>
  (process.env.DEVICES ?? "")
    .split(",")
    .map((entry) => {
      const [type, id] = entry.trim().split(":");
      return { type: type as DeviceType, id: id?.trim() ?? "" };
    })
    .filter((d) => d.id);
