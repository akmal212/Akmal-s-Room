"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Icon from "./Icon";

export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="hd">
      <div>
        <h1>{title}</h1>
        {sub && <div className="sm mute">{sub}</div>}
      </div>
      {right}
    </header>
  );
}

export function OnlineTag({ online, pending, labels = ["Online", "Offline"] }: { online: boolean; pending?: boolean; labels?: [string, string] }) {
  return (
    <span className={`tag ${online ? "g" : pending ? "m" : "r"}`}>
      <i className={`dot${online ? " on" : ""}`} />
      {online ? labels[0] : pending ? "Connecting…" : labels[1]}
    </span>
  );
}

export function Switch({ on, label, disabled, large, onChange }: { on: boolean; label: string; disabled?: boolean; large?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className={`sw${large ? " lg" : ""}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}>
      <i />
    </button>
  );
}

/** Pilihan bersebelahan (tab atau pilihan tunggal). */
export function Segmented<T extends string>({ value, options, green, onChange }: { value: T; options: readonly (readonly [T, string])[]; green?: boolean; onChange: (value: T) => void }) {
  return (
    <div className={`seg${green ? " g" : ""}`}>
      {options.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>
      ))}
    </div>
  );
}

/** Lembar bawah (atau kotak tengah dengan `mid`), ditutup dengan animasi. */
export function Sheet({ title, mid, children, onClose }: { title: string; mid?: boolean; children: (close: (after?: () => void) => void) => ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [out, setOut] = useState(false);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const close = (after?: () => void) => {
    setOut(true);
    setTimeout(() => {
      onClose();
      after?.();
    }, 190);
  };
  return (
    <dialog ref={ref} className={`scrim${mid ? " mid" : ""}${out ? " out" : ""}`} aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className={`sheet${mid ? " m" : ""}`}>
        {mid ? (
          <h2 style={{ fontSize: 18 }}>{title}</h2>
        ) : (
          <>
            <div className="grab" />
            <div className="row sp">
              <h1 style={{ fontSize: 26 }}>{title}</h1>
              <button type="button" className="btn sq" aria-label="Close" onClick={() => close()}><Icon name="x" size={18} stroke={2.6} /></button>
            </div>
          </>
        )}
        {children(close)}
      </div>
    </dialog>
  );
}

export function Field({ label, grow, children }: { label: string; grow?: boolean; children: ReactNode }) {
  return (
    <label className={`fld${grow ? " grow" : ""}`}>
      <span className="sm mute" style={{ fontSize: 11.5 }}>{label}</span>
      {children}
    </label>
  );
}

/** onSlide(done=false) selama digeser, onSlide(done=true) saat dilepas. */
export function Slider({ label, value, min = 0, max = 100, color = "var(--accent)", disabled, onSlide }: { label: string; value: number; min?: number; max?: number; color?: string; disabled?: boolean; onSlide: (value: number, done: boolean) => void }) {
  return (
    <input type="range" className="rng" aria-label={label} min={min} max={max} value={value} disabled={disabled} style={{ "--p": `${((value - min) / (max - min)) * 100}%`, "--c": color } as CSSProperties} onChange={(e) => onSlide(+e.target.value, false)} onPointerUp={(e) => onSlide(+e.currentTarget.value, true)} onKeyUp={(e) => onSlide(+e.currentTarget.value, true)} />
  );
}

export function Confirm({ title, text, ok, danger, onOk, onClose }: { title: string; text: string; ok: string; danger?: boolean; onOk: () => void; onClose: () => void }) {
  return (
    <Sheet mid title={title} onClose={onClose}>
      {(close) => (
        <>
          <p className="mute" style={{ fontWeight: 600 }}>{text}</p>
          <div className="grid2" style={{ gap: 10 }}>
            <button type="button" className="btn" onClick={() => close()}>Cancel</button>
            <button type="button" className={`btn ${danger ? "d" : "p"}`} onClick={() => close(onOk)}>{ok}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
