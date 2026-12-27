// Perangkat tiruan di browser, tanpa jaringan.
import type { Device } from "./config";

type Emit = (id: string, key: string, value: string) => void;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type State = Record<string, any>;

let emit: Emit = () => {};
let states: Record<string, State> = {};
let timer: ReturnType<typeof setInterval>;
let started = 0;
let seconds = 0;

const send = (id: string, key: string, value: unknown) => emit(id, key, typeof value === "string" ? value : JSON.stringify(value));
const later = (id: string, ms: number, fn: () => void) => setTimeout(() => states[id] && fn(), ms);
const stamp = () => ({ uptime_s: Math.floor((Date.now() - started) / 1000) + 5400, ts: Math.floor(Date.now() / 1000) });
const AC_CODES: Record<number, string> = { 20: "B21F28", 21: "B21F68", 22: "B21F78" };

const initial: Record<Device["type"], () => State> = {
  lamp: () => ({
    status: { relay1: "ON", relay2: "OFF", pwm: 70, pwm_saved: 50, on_time: "18:00", off_time: "23:00", on_time2: "18:00", off_time2: "23:00" },
    led: { power: "ON", color: "#B58BFF", brightness: 80, effect: "rainbow", speed: 50, count: 30, active: 30, max: 60, mode: "normal" },
    schedules: [
      { id: 0, en: 1, d: 127, t: "06:00", p: "ON", c: "#FFAA33", b: 30, fx: "solid" },
      { id: 1, en: 1, d: 127, t: "22:00", p: "OFF" },
      { id: 2, en: 0, d: 65, t: "09:00", p: "ON", c: "#6FB1FF", b: 50, fx: "breathe" },
    ],
    computers: [
      { id: 1, name: "Bedroom PC", mac: "A4:BB:6D:11:22:33", ip: "192.168.1.20", online: true },
      { id: 2, name: "Home server", mac: "B8:27:EB:44:55:66", ip: "192.168.1.30", online: false },
    ],
    nextId: 3,
  }),
  fan: () => ({ state: "OFF", source: "MQTT", since: 0 }),
  ir: () => ({ last: "OFF", temp: 0, code: "B27BE0", source: "boot", count: 0, rx: 0, on: null, off: null }),
  window: () => ({ open: false, threshold: 6, dist: 3.4 }),
  power: () => ({ energy: 128.4, backlight: 30 }),
};
const names: Record<Device["type"], string> = { lamp: "Room light", fan: "Fan", ir: "IR AC", window: "Window", power: "Power meter" };

function report(id: string) {
  const s = states[id];
  if (s.type === "lamp") {
    const st = s.status;
    send(id, "status", { ...st, led: s.led, ...stamp() });
    send(id, "relay1/state", st.relay1);
    send(id, "relay2/state", st.relay2);
    send(id, "pwm/state", String(st.pwm));
    send(id, "pwm/saved", String(st.pwm_saved));
    send(id, "led/state", s.led);
    send(id, "led/sched/state", s.schedules);
    send(id, "wol/devices", s.computers);
  } else if (s.type === "fan") {
    send(id, "status", { state: s.state, source: s.source, on_s: s.state === "ON" ? Math.floor((Date.now() - s.since) / 1000) : 0, ...stamp() });
  } else if (s.type === "ir") {
    const left = (end: number) => Math.max(0, Math.round((end - Date.now()) / 1000));
    send(id, "status", { last: s.last, code: s.code, source: s.source, count: s.count, rx: s.rx, temp: s.last === "ON" ? s.temp : undefined, timer_on: s.on ? { left_s: left(s.on.end), temp: s.on.temp } : undefined, timer_off: s.off ? { left_s: left(s.off.end) } : undefined, ...stamp() });
  } else if (s.type === "power") {
    const v = 221 + Math.random() * 2, p = 145 + Math.random() * 12, pf = 0.92;
    s.energy += p / 1800000;
    send(id, "status", { ok: true, v: +v.toFixed(1), i: +(p / v / pf).toFixed(3), p: +p.toFixed(1), e: +s.energy.toFixed(3), hz: 50, pf, backlight: s.backlight, sheets: "ok", sheets_age: seconds % 300, ...stamp() });
  } else {
    s.dist = Math.round(((s.open ? 14.2 : 3.4) + (Math.random() - 0.5) * 0.4) * 10) / 10;
    send(id, "status", { state: s.dist < s.threshold ? "CLOSED" : "OPEN", dist: s.dist, threshold: s.threshold, ...stamp() });
  }
}

function online(id: string) {
  const type = states[id].type as Device["type"];
  send(id, "availability", "online");
  send(id, "info", { type, name: names[type], fw: "demo", ip: "192.168.1.50", rssi: -58, reset: "poweron", ...stamp() });
  report(id);
}

function sendAc(s: State, last: string, temp: number, source: string) {
  Object.assign(s, { last, temp, source, count: s.count + 1, code: last === "OFF" ? "B27BE0" : (AC_CODES[temp] ?? s.code) });
}

function tick() {
  seconds++;
  Object.entries(states).forEach(([id, s]) => {
    if (s.type === "ir") {
      if (s.on && Date.now() >= s.on.end) { sendAc(s, "ON", s.on.temp, "timer"); s.on = null; report(id); }
      if (s.off && Date.now() >= s.off.end) { sendAc(s, "OFF", 0, "timer"); s.off = null; report(id); }
    }
    if (seconds % (s.type === "power" ? 2 : 5) === 0 && (s.type === "window" || s.type === "power")) report(id);
    if (seconds % 30 === 0 && !s.updating) online(id);
  });
}

function scan(id: string) {
  const all = [["192.168.1.1", "F4:EC:38:0A:0B:0C"], ["192.168.1.20", "A4:BB:6D:11:22:33"], ["192.168.1.30", "B8:27:EB:44:55:66"], ["192.168.1.57", "3C:84:6A:5D:EE:01"]].map(([ip, mac]) => ({ ip, mac }));
  let n = 0;
  states[id].scanning = true;
  send(id, "wol/scan/state", { state: "scanning", progress: 0, found: 0 });
  const step = () => {
    if (!states[id].scanning) return;
    send(id, "wol/scan/found", all[n]);
    n++;
    if (n < all.length) {
      send(id, "wol/scan/state", { state: "scanning", progress: n * 25, found: n });
      later(id, 900, step);
    } else {
      send(id, "wol/scan/result", all);
      send(id, "wol/scan/state", { state: "idle", progress: 100, found: n });
    }
  };
  later(id, 600, step);
}

function lamp(id: string, key: string, payload: string, o: State) {
  const s = states[id], st = s.status, led = s.led;
  if (key === "relay1/set") st.relay1 = payload;
  else if (key === "relay2/set") st.relay2 = payload;
  else if (key === "pwm/set") st.pwm = Number(payload);
  else if (key === "pwm/save") st.pwm_saved = st.pwm;
  else if (key === "led/power") led.power = payload;
  else if (key === "led/set") Object.assign(led, o);
  else if (key === "led/count") Object.assign(led, { count: +payload, active: Math.min(led.active, +payload) });
  else if (key === "led/active") led.active = +payload;
  else if (key === "led/scan") led.mode = payload === "START" ? "scan" : payload === "STOP" ? "calibrate" : "normal";
  else if (key === "led/sched/set" && Array.isArray(o)) s.schedules = o.map((x, i) => ({ id: i, ...x }));
  else if (key === "cmd" && o.cmd === "/ubah-jadwal") Object.assign(st, { on_time: o.on_time, off_time: o.off_time });
  else if (key === "cmd" && o.cmd === "/ubah-jadwal2") Object.assign(st, { on_time2: o.on_time2, off_time2: o.off_time2 });
  else if (key === "wol/scan") {
    if (payload === "START") return scan(id);
    s.scanning = false;
    return send(id, "wol/scan/state", { state: "idle", progress: 0, found: 0 });
  } else if (key === "wol/add") {
    const existing = s.computers.find((c: State) => c.mac === o.mac);
    const err = !o.mac ? "mac" : !existing && s.computers.length >= 8 ? "full" : "";
    if (err) return send(id, "wol/result", { action: "add", ok: false, err });
    if (existing) Object.assign(existing, o);
    else s.computers.push({ id: s.nextId++, ...o });
    send(id, "wol/result", { action: "add", ok: true });
  } else if (key === "wol/remove") {
    s.computers = s.computers.filter((c: State) => String(c.id) !== payload);
    send(id, "wol/result", { action: "remove", ok: true });
  } else if (key === "wol/wake") {
    send(id, "wol/result", { action: "wake", ok: true });
    return later(id, 4000, () => {
      const c = s.computers.find((x: State) => String(x.id) === payload);
      if (c) c.online = true;
      report(id);
    });
  } else if (key === "wol/ping") {
    return later(id, 700, () => {
      const c = s.computers.find((x: State) => String(x.id) === payload);
      if (!c) return;
      c.online ??= Math.random() > 0.5;
      report(id);
      send(id, "wol/result", { action: "ping", ok: true, id: c.id, online: c.online, mismatch: false });
    });
  }
  report(id);
}

function ir(id: string, payload: string, o: State) {
  const s = states[id];
  const reply = (r: object) => later(id, 250, () => send(id, "result", r));
  if (o.power) {
    const on = o.power === "ON";
    sendAc(s, o.power, on ? o.temp : 0, "mqtt");
    reply({ ok: true, cmd: on ? "on" : "off", value: o.temp });
  } else if (o.coolix) {
    Object.assign(s, { last: "RAW", code: o.coolix, source: "mqtt", count: s.count + 1 });
    reply({ ok: true, cmd: "send", code: o.coolix });
  } else if (o.timer) {
    const end = Date.now() + o.timer.min * 60000;
    if (o.timer.action === "ON") s.on = { end, temp: o.timer.temp };
    else s.off = { end };
    reply({ ok: true, cmd: "timer", value: o.timer.min });
  } else if (o.timer_cancel) {
    s[o.timer_cancel] = null;
    reply({ ok: true, cmd: "timer_cancel" });
  } else if (payload === "/portal") return reply({ ok: true, cmd: "portal" });
  report(id);
}

function win(id: string, payload: string, o: State) {
  const s = states[id];
  const reply = (r: object) => send(id, "result", r);
  if (o.threshold != null) {
    s.threshold = o.threshold;
    reply({ cmd: "threshold", ok: true, value: s.threshold });
  } else if (o.calibrate != null) {
    return later(id, 2000, () => {
      s.threshold = Math.round((3.4 + o.calibrate) * 10) / 10;
      reply({ cmd: "calibrate", ok: true, value: s.threshold, dist: 3.4 });
      report(id);
    });
  } else if (payload === "/threshold") reply({ cmd: "threshold", ok: true, value: s.threshold });
  else if (payload === "/portal") reply({ cmd: "portal", ok: true });
  report(id);
}

export const demo = {
  start(list: Device[], emitter: Emit) {
    emit = emitter;
    started = Date.now();
    states = Object.fromEntries(list.map((d) => [d.id, { type: d.type, ...initial[d.type]() }]));
    list.forEach((d) => online(d.id));
    timer = setInterval(tick, 1000);
  },
  stop() {
    clearInterval(timer);
    states = {};
  },
  toggleWindow(id: string) {
    if (!states[id]) return;
    states[id].open = !states[id].open;
    report(id);
  },
  handle(id: string, key: string, payload: string) {
    const s = states[id];
    if (!s) return;
    if (payload === "/reboot") {
      send(id, "availability", "offline");
      later(id, 3000, () => online(id));
      return;
    }
    if (payload === "/ota") {
      s.updating = true;
      send(id, "result", { ok: true, cmd: "ota", ip: "192.168.1.50" });
      send(id, "availability", "offline");
      later(id, 20000, () => {
        s.updating = false;
        online(id);
      });
      return;
    }
    let o: State = {};
    try {
      o = JSON.parse(payload) ?? {};
    } catch {}
    if (s.type === "lamp") return lamp(id, key, payload, o);
    if (s.type === "ir") return ir(id, payload, o);
    if (s.type === "window") return win(id, payload, o);
    if (s.type === "power") {
      if (o.backlight != null) s.backlight = o.backlight;
      if (payload === "/reset_energy") s.energy = 0;
      send(id, "result", { ok: true, cmd: o.backlight != null ? "backlight" : payload.slice(1) });
      return report(id);
    }
    if (o.power) {
      if (o.power === "ON" && s.state !== "ON") s.since = Date.now();
      s.state = o.power;
    }
    report(id);
  },
};
