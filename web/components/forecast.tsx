// Bagian cuaca yang dipakai card di Home dan halaman /weather.
import { dayName, type Day, type Hour } from "@/lib/weather";
import { wxIcon } from "./wxIcon";

export function WxIcon({ kind, night = false, size }: { kind: string; night?: boolean; size?: number }) {
  return <span style={{ display: "flex", flex: "none" }} dangerouslySetInnerHTML={{ __html: wxIcon(kind, night, size) }} />;
}

export function HourStrip({ hours }: { hours: Hour[] }) {
  return (
    <span className="wx-hours">
      {hours.map((h, i) => (
        <span key={i}>
          <small>{i === 0 ? "Now" : h.time}</small>
          <WxIcon kind={h.kind} night={h.night} size={30} />
          <b>{h.temp}°</b>
          <small className="wx-rain">{h.rain}%</small>
        </span>
      ))}
    </span>
  );
}

/** Rentang suhu tiap hari digambar pada skala yang sama untuk semua baris. */
export function DayRows({ days }: { days: Day[] }) {
  const lo = Math.min(...days.map((d) => d.min));
  const span = Math.max(...days.map((d) => d.max)) - lo || 1;
  return (
    <span className="wx-days">
      {days.map((d, i) => (
        <span key={d.date} title={d.label}>
          <b>{dayName(d.date, i)}</b>
          <WxIcon kind={d.kind} size={26} />
          <small className="wx-rain">{d.rain}%</small>
          <small>{d.min}°</small>
          <i><i style={{ left: `${((d.min - lo) / span) * 100}%`, width: `${((d.max - d.min) / span) * 100}%` }} /></i>
          <b>{d.max}°</b>
        </span>
      ))}
    </span>
  );
}

/** Latar bergerak sesuai cuaca. Hiasan saja. */
export function WxSky({ kind, night }: { kind: string; night: boolean }) {
  const rain = kind === "rain" || kind === "storm";
  return (
    <span className={`sky ${night ? "night" : "day"} ${kind}`} aria-hidden="true">
      {!night && (kind === "sun" || kind === "cs") && <i className="sk-sun" />}
      {night && !rain && Array.from({ length: 9 }, (_, i) => <i key={`s${i}`} className="sk-star" style={{ left: `${(i * 37) % 92 + 4}%`, top: `${(i * 23) % 55 + 6}%`, animationDelay: `${i * 0.35}s` }} />)}
      {kind !== "sun" && [0, 1, 2].map((i) => <i key={`c${i}`} className="sk-cloud" style={{ top: `${8 + i * 26}%`, animationDelay: `${-i * 11}s`, animationDuration: `${30 + i * 9}s` }} />)}
      {rain && Array.from({ length: 22 }, (_, i) => <i key={`r${i}`} className="sk-drop" style={{ left: `${(i * 47) % 100}%`, animationDelay: `${((i * 13) % 17) / 14}s` }} />)}
      {kind === "storm" && <i className="sk-flash" />}
    </span>
  );
}
