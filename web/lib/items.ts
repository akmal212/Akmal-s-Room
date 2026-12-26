// Daftar "benda" di Beranda, diturunkan dari perangkat. Tipe baru cukup ditambah di sini.
import { devices, getConfig } from "./config";
import { isOnline } from "./devices/common";
import { fanOf, setFan } from "./devices/fan";
import { acOff, acOn, irOf, modeLabel } from "./devices/ir";
import { EFFECTS, lampOf, setDimmer, setLed, setRelay, toggleDimmer } from "./devices/lamp";
import { powerOf } from "./devices/power";
import { windowOf } from "./devices/window";
import { duration } from "./format";

export type Item = {
  key: string;
  id: string;
  icon: string;
  name: string;
  sub: string;
  on: boolean;
  online: boolean;
  /** Warna tile saat menyala. */
  bg: string;
  /** Tile status saja: tidak dihitung "menyala", ketuk = buka halaman. */
  info?: boolean;
  href: string;
  toggle?: () => void;
};

export function homeItems(): Item[] {
  const cfg = getConfig();
  return devices().flatMap(({ id, type }): Item[] => {
    const online = isOnline(id);
    const base = { online, id };
    if (type === "lamp") {
      const L = lampOf(id);
      return [
        { ...base, key: id + "r1", icon: "bulb", name: cfg.r1, sub: L.r1 ? "On" : "Off", on: L.r1, bg: "var(--amber)", href: "/light", toggle: () => setRelay(id, 1, !lampOf(id).r1) },
        { ...base, key: id + "r2", icon: "bulb", name: cfg.r2, sub: L.r2 ? "On" : "Off", on: L.r2, bg: "#FFE07A", href: "/light", toggle: () => setRelay(id, 2, !lampOf(id).r2) },
        { ...base, key: id + "pwm", icon: "sun", name: "Dimmer", sub: L.pwm ? `${L.pwm}%` : "Off", on: L.pwm > 0, bg: "var(--amber)", href: "/light", toggle: () => toggleDimmer(id) },
        { ...base, key: id + "led", icon: "strip", name: "LED strip", sub: L.led.on ? (EFFECTS[L.led.effect] ?? L.led.effect) : "Off", on: L.led.on, bg: "var(--pink)", href: "/led", toggle: () => setLed(id, !lampOf(id).led.on) },
      ];
    }
    if (type === "fan") {
      const F = fanOf(id);
      return [{ ...base, key: id, icon: "fan", name: "Fan", sub: F.on ? `On ${duration(F.onSeconds)}` : "Off", on: F.on, bg: "var(--blue)", href: "/fan", toggle: () => setFan(id, !fanOf(id).on) }];
    }
    if (type === "ir") {
      const A = irOf(id);
      return [{ ...base, key: id, icon: "ac", name: "AC", sub: A.on ? `On ${A.mode === "fan" ? "" : `${A.temp}°C · `}${modeLabel(A.mode)}` : A.last === "NONE" ? "No command yet" : "Off", on: A.on, bg: "var(--cyan)", href: "/ac", toggle: () => (irOf(id).on ? acOff(id) : acOn(id)) }];
    }
    if (type === "window") {
      const W = windowOf(id);
      const sub = !W.has ? "Waiting for data" : `${W.closed ? "Closed" : "Open"}${W.distance > 0 ? ` · ${W.distance.toFixed(1)} cm` : ""}`;
      return [{ ...base, key: id, icon: W.has && !W.closed ? "windowo" : "window", name: "Window", sub, on: W.has, bg: W.closed ? "var(--accent)" : "var(--amber)", info: true, href: "/window" }];
    }
    if (type === "power") {
      const P = powerOf(id);
      return [{ ...base, key: id, icon: "bolt", name: "Power", sub: !P.has ? "Waiting for data" : P.ok ? `${Math.round(P.p)} W` : "No reading", on: P.ok, bg: "var(--accent)", info: true, href: "/power" }];
    }
    return [];
  });
}

/** "Semua nyala" sengaja tidak menyalakan AC. */
export function setAll(on: boolean) {
  devices().forEach(({ id, type }) => {
    if (!isOnline(id)) return;
    if (type === "lamp") {
      setRelay(id, 1, on);
      setRelay(id, 2, on);
      setLed(id, on);
      const L = lampOf(id);
      setDimmer(id, on ? L.pwm || L.saved || 70 : 0);
    }
    if (type === "fan") setFan(id, on);
    if (type === "ir" && !on) acOff(id);
  });
}
