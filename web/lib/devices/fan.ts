import { publish } from "../mqtt";
import { json, patchTopic, receivedAt } from "../store";

export function fanOf(id: string) {
  const st = json<{ state?: string; on_s?: number; source?: string }>(id, "status") ?? {};
  const on = st.state === "ON";
  return { on, onSeconds: on ? (st.on_s ?? 0) + (Date.now() - receivedAt(id, "status")) / 1000 : 0, source: st.source ?? "" };
}

export function setFan(id: string, on: boolean) {
  publish(id, "cmd", { power: on ? "ON" : "OFF" });
  patchTopic(id, "status", { state: on ? "ON" : "OFF", on_s: 0 });
}
