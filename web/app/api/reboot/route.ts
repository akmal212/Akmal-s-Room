import mqtt from "mqtt";
import { NextResponse, type NextRequest } from "next/server";
import { envDevices, same } from "@/lib/server/auth";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const BROKER = "mqtt://broker.emqx.io:1883";
const LISTEN_MS = 6000; // cukup untuk pesan retained dan status power meter yang diulang tiap 5 detik

type Status = { state?: string; timer_on?: object; timer_off?: object };

/** Alasan untuk tidak me-reboot perangkat sekarang, atau kosong kalau boleh. */
function busy(type: string, availability?: string, raw?: string, info?: string) {
  // availability di broker publik kadang basi: info yang masih baru juga berarti hidup
  let ts = 0;
  try {
    ts = Number(JSON.parse(info ?? "{}")?.ts) || 0;
  } catch {}
  if (availability !== "online" && !(Date.now() / 1000 - ts < 75)) return "offline";
  let status: Status = {};
  try {
    status = JSON.parse(raw ?? "{}") ?? {};
  } catch {}
  if (type === "fan" && status.state !== "OFF") return "fan is on";
  if (type === "ir" && (status.timer_on || status.timer_off)) return "timer is running";
  return "";
}

/** Dipanggil cron-job.org sekali sehari dengan header Authorization: Bearer CRON_SECRET. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16 || !same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const devices = envDevices();
  if (!devices.length) return NextResponse.json({ error: "DEVICES is empty" }, { status: 503 });

  const client = mqtt.connect(BROKER, { clientId: "cron-" + Math.random().toString(16).slice(2, 10), reconnectPeriod: 0, connectTimeout: 8000 });
  try {
    await new Promise<void>((resolve, reject) => {
      client.once("connect", () => resolve());
      client.once("error", reject);
      client.once("close", () => reject(new Error("closed")));
    });
    const seen: Record<string, string> = {};
    client.on("message", (topic, body) => void (seen[topic] = body.toString()));
    await client.subscribeAsync(devices.flatMap(({ id }) => [`home/${id}/availability`, `home/${id}/status`, `home/${id}/info`]));
    await new Promise((resolve) => setTimeout(resolve, LISTEN_MS));

    const results = [];
    for (const { type, id } of devices) {
      const reason = busy(type, seen[`home/${id}/availability`], seen[`home/${id}/status`], seen[`home/${id}/info`]);
      if (!reason) await client.publishAsync(`home/${id}/cmd`, "/reboot", { qos: 1 });
      results.push({ type, result: reason ? `skipped: ${reason}` : "rebooting" }); // tanpa device ID
    }
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ error: "Broker is not reachable" }, { status: 502 });
  } finally {
    client.on("error", () => {});
    client.end(true);
  }
}
