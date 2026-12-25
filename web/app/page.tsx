"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties, type MouseEvent } from "react";
import ActivityLog from "@/components/ActivityLog";
import Icon from "@/components/Icon";
import { PageHeader } from "@/components/ui";
import WeatherCard from "@/components/WeatherCard";
import { devices, getConfig, saveConfig } from "@/lib/config";
import { greeting } from "@/lib/format";
import { offlineLabel } from "@/lib/devices/common";
import { homeItems, setAll, type Item } from "@/lib/items";
import { connect, connection } from "@/lib/mqtt";
import { notify, useStore } from "@/lib/store";
import { toast } from "@/lib/toast";

const CONNECTION = { on: ["Online", "g"], connecting: ["Connecting…", "m"], off: ["Offline", "r"], demo: ["Demo mode", "a"] } as const;
const FILTERS = [["all", "All"], ["on", "On"], ["off", "Off"]] as const;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Ganti tema dengan efek lingkaran dari tombol. */
function toggleTheme(e: MouseEvent<HTMLButtonElement>) {
  const root = document.documentElement;
  const theme = root.dataset.theme === "dark" ? "light" : "dark";
  const r = e.currentTarget.getBoundingClientRect();
  root.style.setProperty("--vx", `${r.left + r.width / 2}px`);
  root.style.setProperty("--vy", `${r.top + r.height / 2}px`);
  const apply = () => {
    root.dataset.theme = theme;
    saveConfig({ theme });
    notify();
  };
  if (document.startViewTransition && !reducedMotion()) document.startViewTransition(apply);
  else apply();
}

export default function Home() {
  useStore();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const items = homeItems();
  const live = items.filter((i) => i.online && !i.info);
  const lit = live.filter((i) => i.on).length;
  const shown = items.filter((i) => filter === "all" || (!i.info && i.on === (filter === "on")));
  const [label, tone] = CONNECTION[connection()];
  const dark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
  const all = (on: boolean) => {
    setAll(on);
    toast(on ? "Everything turned on" : "Everything turned off");
  };

  return (
    <>
      <PageHeader
        title={getConfig().name}
        sub={`${greeting()}, ${getConfig().room}`}
        right={
          <div className="row" style={{ gap: 8 }}>
            <span className={`tag ${tone}`}>{label}</span>
            <button type="button" className="tbtn" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggleTheme}>
              <Icon name={dark ? "sun" : "moon"} stroke={2.3} />
            </button>
          </div>
        }
      />

      <div className="cols home">
      <div className="col">
      <WeatherCard />

      <div className="hero">
        <div>
          <div className="sm" style={{ opacity: 0.8 }}>On now</div>
          <div className="row" style={{ gap: 8, alignItems: "baseline" }}>
            <span className="big">{lit}</span>
            <span style={{ fontSize: 20, fontWeight: 800 }}>of {live.length} devices</span>
          </div>
        </div>
        <div className="grid2" style={{ gap: 10 }}>
          <button type="button" className="btn" style={{ background: "#fff", color: "#101410" }} onClick={() => all(true)}>All on</button>
          <button type="button" className="btn" style={{ background: "#101410", color: "#F0F4E8" }} onClick={() => all(false)}>All off</button>
        </div>
      </div>

      </div>
      <div className="col">
      <div className="row w" role="group" aria-label="Filter devices">
        {FILTERS.map(([key, text]) => (
          <button key={key} type="button" className="fx" aria-pressed={filter === key} onClick={() => setFilter(key)}>{text}</button>
        ))}
      </div>

      {shown.length > 0 && <div className="sm mute hint">Tap to switch · hold a card to open its settings</div>}
      {shown.length > 0 && <div className="grid2 tiles">{shown.map((item) => <Tile key={item.key} item={item} />)}</div>}
      {!shown.length && devices().length > 0 && <div className="empty">No devices in this filter</div>}
      {!devices().length && (
        <>
          <div className="empty">No devices yet. Add them in Settings, or try it first with demo devices.</div>
          <div className="grid2" style={{ gap: 10 }}>
            <button type="button" className="btn p" onClick={() => { saveConfig({ demo: true }); connect(); }}>Try demo mode</button>
            <Link href="/settings" className="btn">Open Settings</Link>
          </div>
        </>
      )}
      </div>
      </div>
      {devices().length > 0 && <ActivityLog />}
    </>
  );
}

/** Animasi klik tile: mantul + riak + ikon goyang. */
function press(e: MouseEvent<HTMLElement>) {
  if (reducedMotion()) return;
  const el = e.currentTarget;
  const easing = "cubic-bezier(.16,1,.3,1)";
  el.animate([{ transform: "scale(1)" }, { transform: "scale(.95)", offset: 0.25 }, { transform: "scale(1)" }], { duration: 480, easing });
  el.querySelector(".bic")?.animate([{ transform: "none" }, { transform: "scale(1.12) rotate(-6deg)", offset: 0.35 }, { transform: "none" }], { duration: 600, easing });
  const r = el.getBoundingClientRect(), wrap = document.createElement("span"), dot = document.createElement("i"), size = Math.hypot(r.width, r.height) * 2;
  const x = (e.clientX || r.left + r.width / 2) - r.left, y = (e.clientY || r.top + r.height / 2) - r.top;
  wrap.className = "rpl";
  wrap.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  dot.style.cssText = `width:${size}px;height:${size}px;left:${x - size / 2}px;top:${y - size / 2}px`;
  wrap.appendChild(dot);
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 650);
}

const HOLD_MS = 550;

/** Tekan lama membuka halaman pengaturan perangkat; ketukan biasa tetap menyalakan/mematikan. */
function useHold(open: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef<[number, number]>([0, 0]);
  const fired = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return {
    consumed: () => {
      const was = fired.current;
      fired.current = false;
      return was;
    },
    props: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.button > 0) return;
        fired.current = false;
        start.current = [e.clientX, e.clientY];
        cancel();
        timer.current = setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(25);
          open();
        }, HOLD_MS);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}

function Tile({ item }: { item: Item }) {
  const router = useRouter();
  const hold = useHold(() => router.push(item.href));
  const lit = item.on && item.online;
  const inner = (
    <>
      <span className="row sp" style={{ width: "100%", alignItems: "flex-start" }}>
        <span className={`bic${item.icon === "fan" ? " spin" : ""}`}><Icon name={item.icon} size={38} stroke={2} /></span>
        <span className="pw"><Icon name={item.toggle ? "power" : "chev"} size={15} stroke={2.6} /></span>
      </span>
      <span className="tx">
        <span className="nm">{item.name}</span>
        <span className="st">{item.online ? item.sub : offlineLabel(item.id)}</span>
      </span>
      {item.icon === "strip" && <span className={`lbar${lit ? " rb" : ""}`} />}
    </>
  );
  if (!item.toggle)
    return <Link href={item.href} className="tile" style={lit ? { background: item.bg, color: "var(--on)" } : undefined} onClick={(e) => hold.consumed() && e.preventDefault()} {...hold.props}>{inner}</Link>;
  return (
    <button type="button" className="tile" style={{ "--tc": item.bg } as CSSProperties} aria-pressed={lit} aria-disabled={!item.online} title="Hold to open settings" onClick={(e) => { if (hold.consumed() || !item.online) return; press(e); item.toggle?.(); }} {...hold.props}>{inner}</button>
  );
}
