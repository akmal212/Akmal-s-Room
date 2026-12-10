"use client";
import Icon from "./Icon";
import { wxIcon } from "./wxIcon";
import { useWeather } from "@/lib/weather";

export default function WeatherCard() {
  const { weather: w, failed, city, refresh } = useWeather();
  if (!w)
    return (
      <button type="button" className="card wx" onClick={refresh} aria-label="Load weather">
        <div className="row">
          <div className="ibox" style={{ background: "var(--card2)", color: "var(--fg)" }}><Icon name="sun" /></div>
          <div className="grow">
            <h2>{city} weather</h2>
            <div className="sm mute">{failed ? "Couldn't load. Tap to try again." : "Loading…"}</div>
          </div>
        </div>
      </button>
    );
  return (
    <button type="button" className="card wx" onClick={refresh} aria-label={`${city} weather: ${w.temp} degrees, ${w.label}. Tap to refresh`}>
      <div className="row" style={{ gap: 12 }}>
        <span style={{ display: "flex" }} dangerouslySetInnerHTML={{ __html: wxIcon(w.kind, w.night) }} />
        <div className="grow">
          <div className="tmp">{w.temp}°<small> feels {w.feels}°</small></div>
          <div style={{ fontSize: 13.5, fontWeight: 700 }}>{w.label} · {city}</div>
        </div>
      </div>
      <div className="st4">
        <span>Humidity<b>{w.humidity}%</b></span>
        <span>Wind<b>{w.wind} km/h</b></span>
        <span>Rain<b>{w.rain}%</b></span>
        <span>High<b>{w.high}°</b></span>
      </div>
      {failed && <div className="sm mute">Update failed, showing the last data.</div>}
    </button>
  );
}
