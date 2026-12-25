"use client";
import { useState } from "react";
import { NoDevice } from "@/components/device";
import LedControls from "@/components/led/Controls";
import LedSchedules from "@/components/led/Schedules";
import { PageHeader, Segmented, Switch } from "@/components/ui";
import { firstOf } from "@/lib/config";
import { isOnline, offlineLabel } from "@/lib/devices/common";
import { EFFECTS, lampOf, setLed } from "@/lib/devices/lamp";
import { useStore } from "@/lib/store";

const TABS = [["control", "Controls"], ["schedule", "Schedule"]] as const;

export default function LedPage() {
  useStore();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("control");
  const device = firstOf("lamp");
  if (!device) return <NoDevice title="LED Strip" type="lamp" />;

  const id = device.id;
  const online = isOnline(id);
  const { led } = lampOf(id);
  return (
    <>
      <PageHeader
        title="LED Strip"
        sub={!online ? offlineLabel(id) : led.on ? `${EFFECTS[led.effect] ?? led.effect}, ${led.active || led.count} LEDs on` : "Off"}
        right={<Switch large on={led.on} label="LED strip" disabled={!online} onChange={(on) => setLed(id, on)} />}
      />
      <Segmented value={tab} options={TABS} onChange={setTab} />
      {tab === "control" ? <LedControls id={id} online={online} /> : <div className="col narrow"><LedSchedules id={id} online={online} /></div>}
    </>
  );
}
