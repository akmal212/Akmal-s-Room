// Gauge setengah lingkaran: pita luar = tiga daerah, busur tebal = nilai sekarang dengan warna daerahnya.
import type { GaugeRange } from "@/lib/power-settings";

export const ZONE = { good: "var(--accent)", warn: "var(--amber)", bad: "var(--bad)" };
export type Zones = [string, string, string]; // warna daerah bawah, tengah, atas

const arc = (r: number) => `M${60 - r} 62A${r} ${r} 0 0 1 ${60 + r} 62`;

export function Gauge({ label, value, digits, unit, range, zones }: { label: string; value: number | null; digits: number; unit: string; range: GaugeRange; zones: Zones }) {
  const { min, max, a, b } = range;
  const at = (v: number) => Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
  const color = value == null ? "var(--mute)" : zones[value < a ? 0 : value < b ? 1 : 2];
  const text = value == null ? "–" : value.toFixed(digits);
  const bands = [[0, at(a)], [at(a), at(b)], [at(b), 100]];
  return (
    <figure className="gg">
      <figcaption>{label}</figcaption>
      <svg viewBox="0 0 120 74" role="img" aria-label={`${label}: ${text} ${unit}, scale ${min} to ${max}`}>
        {bands.map(([from, to], i) => (
          <path key={i} d={arc(55)} pathLength={100} fill="none" stroke={zones[i]} strokeWidth={4} strokeDasharray={`0 ${from} ${to - from} 100`} />
        ))}
        <path d={arc(43)} fill="none" stroke="var(--track)" strokeWidth={15} />
        <path className="fill" d={arc(43)} pathLength={100} fill="none" stroke={color} strokeWidth={15} strokeDasharray={`${value == null ? 0 : at(value)} 100`} />
        <text className="val" x={60} y={59} textAnchor="middle">{text}</text>
        <text x={60} y={71} textAnchor="middle">{unit}</text>
        <text x={17} y={72} textAnchor="middle">{min}</text>
        <text x={103} y={72} textAnchor="middle">{max}</text>
      </svg>
    </figure>
  );
}
