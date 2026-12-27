"use client";
// Grafik SVG satu seri (garis atau batang), tanpa library. Sentuh/arahkan atau tombol panah untuk membaca nilai.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

/** short = label sumbu; "" = titik ini tidak diberi label. */
export type Point = { x: string; y: number | null; short?: string };

type Props = {
  data: Point[];
  label: string;
  unit: string;
  color: string;
  type?: "line" | "bar";
  height?: number;
  /** Sumbu mulai dari 0 (batang selalu dari 0). */
  zero?: boolean;
  /** Batas atas tetap, mis. 100 untuk persen. */
  max?: number;
};

const LEFT = 38, RIGHT = 8, TOP = 10, BOTTOM = 22;

/** Jarak garis bantu yang bulat: 1, 2, 2.5, 5 × 10ⁿ. */
function niceStep(range: number) {
  const raw = range / 3;
  const unit = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= raw)!;
}

const round = (v: number) => Number(v.toFixed(3));

export function Chart({ data, label, unit, color, type = "line", height = 160, zero, max }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const values = data.flatMap((p) => (p.y == null ? [] : [p.y]));
  if (!values.length) return <div className="empty">No data yet</div>;

  const bar = type === "bar";
  const top = max ?? Math.max(...values);
  const bottom = bar || zero ? 0 : Math.min(...values);
  const step = niceStep(top - bottom || Math.abs(top) || 1);
  const lo = Math.floor(bottom / step) * step;
  const hi = Math.max(Math.ceil(top / step) * step, lo + step);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => round(lo + i * step));

  const n = data.length;
  const iw = Math.max(width - LEFT - RIGHT, 1), ih = height - TOP - BOTTOM;
  const slot = iw / (bar ? n : Math.max(n - 1, 1));
  const px = (i: number) => LEFT + (bar ? slot * (i + 0.5) : n === 1 ? iw / 2 : slot * i);
  const py = (v: number) => TOP + ih - ((v - lo) / (hi - lo)) * ih;
  const labelled = data.flatMap((p, i) => (p.short === "" ? [] : [i]));
  const every = Math.max(1, Math.ceil(labelled.length / Math.max(1, Math.floor(iw / 46))));
  const barWidth = Math.max(1, Math.min(24, slot - 2));

  // garis terputus di data yang kosong
  const segments: number[][] = [];
  data.forEach((p, i) => {
    if (p.y == null) return;
    if (i > 0 && data[i - 1].y != null && segments.length) segments[segments.length - 1].push(i);
    else segments.push([i]);
  });
  const line = (ids: number[]) => ids.map((i, k) => `${k ? "L" : "M"}${px(i)} ${py(data[i].y!)}`).join("");
  const last = segments[segments.length - 1];

  const column = (i: number) => {
    const x = px(i) - barWidth / 2, y = py(data[i].y!), base = py(lo), r = Math.min(4, barWidth / 2, base - y);
    return `M${x} ${base}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + barWidth - r}Q${x + barWidth} ${y} ${x + barWidth} ${y + r}V${base}Z`;
  };

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT;
    setAt(Math.min(n - 1, Math.max(0, bar ? Math.floor(x / slot) : Math.round(x / slot))));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((i) => Math.min(n - 1, Math.max(0, (i ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
  };

  const point = at == null ? null : data[at];
  const summary = `${label}. Lowest ${round(Math.min(...values))}${unit}, highest ${round(Math.max(...values))}${unit}. Use arrow keys to read values.`;

  return (
    <div ref={box} className="chart" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={summary} tabIndex={0} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={LEFT} x2={width - RIGHT} y1={py(t)} y2={py(t)} />
              <text x={LEFT - 6} y={py(t) + 3.5} textAnchor="end">{t}</text>
            </g>
          ))}
          {labelled.map((i, k) => k % every === 0 && <text key={i} x={px(i)} y={height - 5} textAnchor="middle">{data[i].short ?? data[i].x}</text>)}
          {bar ? (
            data.map((p, i) => p.y != null && p.y > lo && <path key={i} d={column(i)} fill={color} opacity={at == null || at === i ? 1 : 0.45} />)
          ) : (
            <>
              {segments.map((ids) => ids.length > 1 && <path key={`a${ids[0]}`} d={`${line(ids)}L${px(ids[ids.length - 1])} ${py(lo)}L${px(ids[0])} ${py(lo)}Z`} fill={color} opacity={0.1} />)}
              {segments.map((ids) => ids.length > 1 && <path key={`l${ids[0]}`} d={line(ids)} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />)}
              {segments.map((ids) => ids.length === 1 && <circle key={`d${ids[0]}`} cx={px(ids[0])} cy={py(data[ids[0]].y!)} r={2.5} fill={color} />)}
              <circle className="end" cx={px(last[last.length - 1])} cy={py(data[last[last.length - 1]].y!)} r={4} fill={color} />
            </>
          )}
          {point && !bar && (
            <>
              <line className="cross" x1={px(at!)} x2={px(at!)} y1={TOP} y2={TOP + ih} />
              {point.y != null && <circle className="end" cx={px(at!)} cy={py(point.y)} r={4} fill={color} />}
            </>
          )}
        </svg>
      )}
      {point && (
        <div className="tip" role="status" style={{ left: Math.min(Math.max(px(at!), 44), width - 44) }}>
          <b>{point.y == null ? "No data" : `${round(point.y)}${unit}`}</b> {point.x}
        </div>
      )}
    </div>
  );
}
