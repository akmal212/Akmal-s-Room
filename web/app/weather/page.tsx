"use client";
import { Chart } from "@/components/charts";
import { DayRows, HourStrip, WxIcon, WxSky } from "@/components/forecast";
import Icon from "@/components/Icon";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/lib/store";
import { uvLevel, useWeather } from "@/lib/weather";

export default function WeatherPage() {
  useStore();
  const { weather: w, failed, city, refresh } = useWeather();
  const updated = w?.at ? new Date(w.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
  const header = (
    <PageHeader
      title="Weather"
      sub={`${city}${updated ? ` · updated ${updated}` : ""}`}
      right={<button type="button" className="tbtn" aria-label="Refresh weather" onClick={refresh}><Icon name="refresh" stroke={2.3} /></button>}
    />
  );
  if (!w)
    return (
      <>
        {header}
        <div className="empty">{failed ? "Couldn't load the weather. Tap refresh to try again." : "Loading…"}</div>
      </>
    );

  const details: [string, string][] = [
    ["Humidity", `${w.humidity}%`],
    ["Wind", `${w.wind} km/h ${w.windDir}`],
    ["Gusts", `${w.gust} km/h`],
    ["Pressure", `${w.pressure} hPa`],
    ["Cloud cover", `${w.cloud}%`],
    ["UV index", `${w.uv} · ${uvLevel(w.uv)}`],
    ["UV peak today", `${w.uvMax} · ${uvLevel(w.uvMax)}`],
    ["Rain today", `${w.rainMm} mm · ${w.rain}%`],
    ["Sunrise", w.sunrise],
    ["Sunset", w.sunset],
  ];

  return (
    <>
      {header}
      {failed && <div className="note">Update failed, showing the last data.</div>}
      <div className="cols">
        <div className="col">
          <section className="card wxhero">
            <WxSky kind={w.kind} night={w.night} />
            <div className="row" style={{ gap: 16 }}>
              <WxIcon kind={w.kind} night={w.night} size={96} />
              <div className="grow">
                <div className="big">{w.temp}°</div>
                <h2>{w.label}</h2>
                <div className="sm">Feels like {w.feels}° · High {w.high}° · Low {w.low}°</div>
              </div>
            </div>
          </section>

          <section className="card">
            <h2>Next 24 hours</h2>
            <div className="wx-scroll"><HourStrip hours={w.hours} /></div>
            <div className="sm mute">Temperature and chance of rain</div>
          </section>

          <section className="card">
            <h2>Temperature (°C)</h2>
            <Chart label="Temperature for the next 24 hours" unit="°" color="var(--c-temp)" data={w.hours.map((h) => ({ x: h.time, y: h.temp }))} />
            <h2>Chance of rain (%)</h2>
            <Chart label="Chance of rain for the next 24 hours" unit="%" color="var(--c-rain)" type="bar" max={100} height={120} data={w.hours.map((h) => ({ x: h.time, y: h.rain }))} />
          </section>
        </div>

        <div className="col">
          <section className="card">
            <h2>7-day forecast</h2>
            <DayRows days={w.days} />
          </section>

          <section className="card">
            <h2>Today</h2>
            <dl className="wx-details">
              {details.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <div className="sm mute">Forecast data: Open-Meteo.com</div>
        </div>
      </div>
    </>
  );
}
