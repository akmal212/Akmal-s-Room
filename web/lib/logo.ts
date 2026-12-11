export const DEFAULT_LOGO = "/logo.png";

/** Hanya gambar di folder logo/ pada Vercel Blob yang diterima. */
export function isLogoUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith("/logo/");
  } catch {
    return false;
  }
}
