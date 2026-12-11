// Manifest dibuat per permintaan supaya ikon layar utama mengikuti logo yang dipilih.
import type { MetadataRoute } from "next";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOGO, isLogoUrl } from "@/lib/logo";

export function GET(request: NextRequest) {
  const logo = request.nextUrl.searchParams.get("logo") ?? "";
  const name = (request.nextUrl.searchParams.get("name") ?? "").slice(0, 40) || "Akmal's Room";
  const src = isLogoUrl(logo) ? logo : DEFAULT_LOGO;
  const manifest: MetadataRoute.Manifest = {
    name,
    short_name: name,
    start_url: "/",
    display: "standalone",
    background_color: "#F0F4E8",
    theme_color: "#F0F4E8",
    icons: ["192x192", "512x512"].map((sizes) => ({ src, sizes, type: "image/png" })),
  };
  return NextResponse.json(manifest, { headers: { "Content-Type": "application/manifest+json" } });
}
