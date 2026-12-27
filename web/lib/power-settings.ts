// Tarif dan batas gauge. Dipakai browser dan server (Vercel Blob).
export type GaugeKey = "p" | "v" | "i" | "pf";
/** min..a = daerah bawah, a..b = tengah, b..max = atas. */
export type GaugeRange = { min: number; max: number; a: number; b: number };
export type PowerSettings = { tariff: number; gauges: Record<GaugeKey, GaugeRange> };

export const GAUGE_KEYS: GaugeKey[] = ["p", "v", "i", "pf"];
export const DEFAULT_SETTINGS: PowerSettings = {
  tariff: 0, // Rp per kWh, 0 = belum diisi
  gauges: {
    p: { min: 0, max: 2200, a: 900, b: 1700 },
    v: { min: 180, max: 250, a: 210, b: 235 },
    i: { min: 0, max: 10, a: 4, b: 8 },
    pf: { min: 0, max: 1, a: 0.5, b: 0.85 },
  },
};

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** null kalau ada angka yang tidak masuk akal. */
export function parseSettings(input: unknown): PowerSettings | null {
  const o = input as { tariff?: unknown; gauges?: Record<string, Partial<Record<keyof GaugeRange, unknown>>> } | null;
  const tariff = num(o?.tariff);
  if (tariff == null || tariff < 0 || tariff > 1e7 || !o?.gauges) return null;
  const gauges = {} as PowerSettings["gauges"];
  for (const key of GAUGE_KEYS) {
    const g = o.gauges[key];
    const min = num(g?.min), max = num(g?.max), a = num(g?.a), b = num(g?.b);
    if (min == null || max == null || a == null || b == null || !(min < max && min <= a && a <= b && b <= max)) return null;
    gauges[key] = { min, max, a, b };
  }
  return { tariff, gauges };
}
