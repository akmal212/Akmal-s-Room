"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import Icon from "./Icon";
import { getConfig, saveConfig } from "@/lib/config";
import { DEFAULT_LOGO } from "@/lib/logo";
import { getSession } from "@/lib/session";
import { notify } from "@/lib/store";
import { toast } from "@/lib/toast";

/** Dijadikan PNG persegi 512px di browser, supaya kecil dan pas untuk ikon HP. */
async function toSquarePng(file: File) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 512, 512);
  const scale = Math.min(512 / image.width, 512 / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  g.drawImage(image, (512 - w) / 2, (512 - h) / 2, w, h);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error())), "image/png"));
}

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

export default function LogoPicker() {
  const [logos, setLogos] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const current = getConfig().logo || DEFAULT_LOGO;

  const pick = (url: string) => {
    saveConfig({ logo: url === DEFAULT_LOGO ? "" : url });
    notify();
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast(error instanceof Error && error.message ? error.message : "Couldn't read that image");
    }
    setBusy(false);
  };
  const load = () => run(async () => setLogos((await api("/api/logo")).logos));
  const upload = (file: File) =>
    run(async () => {
      const { url } = await api("/api/logo", { method: "POST", body: await toSquarePng(file) });
      setLogos((list) => [...(list ?? []), url]);
      pick(url);
      toast("Logo uploaded");
    });
  const remove = (url: string) =>
    run(async () => {
      await api("/api/logo?url=" + encodeURIComponent(url), { method: "DELETE" });
      setLogos((list) => (list ?? []).filter((l) => l !== url));
      if (url === current) pick(DEFAULT_LOGO);
    });

  return (
    <section className="card">
      <div className="row sp"><h2>Logo</h2><img className="logo" src={current} alt="Current logo" /></div>
      {getSession() !== "in" ? (
        <div className="sm mute">Sign-in is not set up here, so logos can’t be uploaded.</div>
      ) : (
        <>
          {logos && (
            <div className="logos">
              {[DEFAULT_LOGO, ...logos].map((url) => (
                <div key={url} className="item">
                  <button type="button" aria-pressed={url === current} aria-label="Use this logo" onClick={() => pick(url)}><img src={url} alt="" /></button>
                  {url !== DEFAULT_LOGO && <button type="button" className="btn s sq" aria-label="Delete logo" disabled={busy} onClick={() => remove(url)}><Icon name="trash" size={16} /></button>}
                </div>
              ))}
            </div>
          )}
          <div className="row w">
            {!logos && <button type="button" className="btn" disabled={busy} onClick={load}>Choose logo</button>}
            <label className="btn p">
              {busy ? "Working…" : "Upload image"}
              <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) upload(file); }} />
            </label>
          </div>
          <div className="sm mute">For the home screen icon: pick a logo, then use “Add to Home Screen”. If you change it later, remove the icon and add it again.</div>
        </>
      )}
    </section>
  );
}
