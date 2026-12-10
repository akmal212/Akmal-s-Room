import { json } from "../store";

export function windowOf(id: string) {
  const st = json<{ state?: string; dist?: number; threshold?: number }>(id, "status") ?? {};
  const has = st.state === "CLOSED" || st.state === "OPEN";
  return { has, closed: st.state === "CLOSED", distance: has ? (st.dist ?? -1) : -1, threshold: has ? (st.threshold ?? 0) : 0 };
}
