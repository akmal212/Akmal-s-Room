"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import Icon from "./Icon";
import { Confirm, OnlineTag, PageHeader } from "./ui";
import { infoOf, isOnline, isPending, lastSeen, uptimeOf } from "@/lib/devices/common";
import { duration } from "@/lib/format";
import { publish } from "@/lib/mqtt";
import { requestUpdate, updateOf, updateRequested } from "@/lib/ota";
import { useTick } from "@/lib/store";
import { toast } from "@/lib/toast";

export function DeviceHeader({ id, title, sub }: { id: string; title: string; sub?: string }) {
  useTick();
  const online = isOnline(id);
  const up = uptimeOf(id);
  const seen = lastSeen(id);
  const state = online ? ` · up ${up == null ? "–" : duration(up)}` : seen ? ` · last online ${seen}` : "";
  return <PageHeader title={title} sub={sub ?? `Firmware ${infoOf(id).fw ?? "–"}${state}`} right={updateOf(id) ? <span className="tag a">Update mode</span> : <OnlineTag online={online} pending={isPending(id)} />} />;
}

export function NoDevice({ title, type }: { title: string; type: string }) {
  return (
    <>
      <PageHeader title={title} sub="No device yet" />
      <div className="empty">Add a device of type {type} in Settings.</div>
      <Link href="/settings" className="btn p">Open Settings</Link>
    </>
  );
}

/** Baris bawah kartu status saat perangkat offline. */
export function OfflineFoot({ id }: { id: string }) {
  const seen = lastSeen(id);
  if (updateOf(id)) return <div className="sm" style={{ opacity: 0.8 }}>Everything except the firmware update is paused</div>;
  if (isPending(id)) return <div className="sm" style={{ opacity: 0.8 }}>Connecting, waiting for the device status…</div>;
  return (
    <>
      {seen && (
        <div className="row" style={{ gap: 8, fontSize: 13.5, fontWeight: 800 }}>
          <Icon name="clock" size={18} stroke={2.4} />
          <span>Last online {seen}</span>
        </div>
      )}
      <div className="sm" style={{ opacity: 0.8 }}>The device is not connected to the broker</div>
    </>
  );
}

export function CardTitle({ icon, title, sub }: { icon: string; title: string; sub: ReactNode }) {
  return (
    <div className="row">
      <div className="ibox" style={{ background: "var(--card2)", color: "var(--fg)" }}><Icon name={icon} /></div>
      <div className="grow">
        <h2>{title}</h2>
        <div className="sm mute">{sub}</div>
      </div>
    </div>
  );
}

export function DeviceCard({ id, name, portalText }: { id: string; name: string; portalText?: string }) {
  const info = infoOf(id);
  const online = isOnline(id);
  const [ask, setAsk] = useState<"reboot" | "portal" | "update" | null>(null);
  const update = updateOf(id);
  const waiting = updateRequested(id);
  const reboot = (
    <button type="button" className="btn d" disabled={!online} onClick={() => setAsk("reboot")}>
      <Icon name="power" size={18} stroke={2.4} />Reboot
    </button>
  );
  const updateButton = (
    <button type="button" className="btn" disabled={!online || waiting} onClick={() => setAsk("update")}>
      <Icon name="chip" size={18} stroke={2.4} />{waiting ? "Waiting…" : "Update firmware"}
    </button>
  );
  if (update)
    return (
      <section className="card">
        <CardTitle icon="chip" title="Update mode" sub={`Closes by itself in ${update.minutes} min`} />
        <a className="btn p" href={update.url} target="_blank" rel="noreferrer">Open the update page</a>
        <div className="note">Use the same WiFi as the device, sign in with the update password, then choose the .bin file for this device. The device restarts when it is done, or when you press Cancel on that page.</div>
      </section>
    );
  return (
    <section className="card">
      <CardTitle icon="chip" title={portalText ? "WiFi and device" : "Device"} sub={info.ip ? `${info.ip} · ${info.rssi} dBm` : "No info from the device yet"} />
      <div className="fldrow">
        <div className="fld"><span className="sm mute">Firmware</span><b>{info.fw ?? "–"}</b></div>
        <div className="fld"><span className="sm mute">Last reset</span><b>{info.reset ?? "–"}</b></div>
      </div>
      {portalText ? (
        <>
          <div className="grid2" style={{ gap: 10 }}>
            <button type="button" className="btn" disabled={!online} onClick={() => setAsk("portal")}>Setup portal</button>
            {reboot}
          </div>
          {updateButton}
          <div className="note">{portalText}</div>
        </>
      ) : (
        <div className="grid2" style={{ gap: 10 }}>
          {updateButton}
          {reboot}
        </div>
      )}
      {ask === "reboot" && <Confirm title={`Reboot ${name}?`} text="The device restarts for about 10 seconds and goes offline briefly." ok="Reboot" danger onClose={() => setAsk(null)} onOk={() => { publish(id, "cmd", "/reboot"); toast("Reboot command sent"); }} />}
      {ask === "update" && <Confirm title={`Update ${name} firmware?`} text="Everything on this device pauses for up to 10 minutes while its update page is open. Lights and relays stay as they are." ok="Yes, update" onClose={() => setAsk(null)} onOk={() => requestUpdate(id)} />}
      {ask === "portal" && <Confirm title="Open the setup portal?" text={portalText!} ok="Open" onClose={() => setAsk(null)} onOk={() => publish(id, "cmd", "/portal")} />}
    </section>
  );
}
