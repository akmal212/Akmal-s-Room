"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Guest from "./Guest";
import Icon from "./Icon";
import Login from "./Login";
import { getConfig, isLoaded, loadConfig } from "@/lib/config";
import { DEFAULT_LOGO } from "@/lib/logo";
import { connect, connection, watchResume } from "@/lib/mqtt";
import { checkSession, getSession } from "@/lib/session";
import { notify, useStore } from "@/lib/store";
import { useToast } from "@/lib/toast";

/* Menu dikelompokkan menurut papan yang mengendalikannya. */
const GROUPS = [
  { title: "", pages: [{ href: "/", icon: "home", label: "Home" }] },
  {
    title: "ESP32-S3 · Desk",
    pages: [
      { href: "/light", icon: "bulb", label: "Light" },
      { href: "/led", icon: "strip", label: "LED Strip" },
      { href: "/computer", icon: "pc", label: "Computers" },
    ],
  },
  {
    title: "ESP8266",
    pages: [
      { href: "/fan", icon: "fan", label: "Fan" },
      { href: "/ac", icon: "ac", label: "AC" },
      { href: "/window", icon: "window", label: "Window" },
    ],
  },
  { title: "ESP32", pages: [{ href: "/power", icon: "bolt", label: "Power" }] },
  // halaman di luar app ini: tautan biasa, supaya tidak di-prefetch
  { title: "ThinkPad", pages: [{ href: "/api/print/open", icon: "printer", label: "Print", external: true }] },
  { title: "", pages: [{ href: "/settings", icon: "gear", label: "Settings" }] },
];
const DOT = { on: "dot on", demo: "dot on", connecting: "dot", off: "dot" } as const;

function Menu({ path, onPick }: { path: string; onPick?: () => void }) {
  return (
    <nav className="menu" aria-label="Main navigation">
      {GROUPS.map((g, i) => (
        <div key={i} className="mgrp" role={g.title ? "group" : undefined} aria-label={g.title || undefined}>
          {g.title && <div className="mh" aria-hidden="true">{g.title}</div>}
          {g.pages.map((p) => {
            const body = (
              <>
                <Icon name={p.icon} />
                <span>{p.label}</span>
              </>
            );
            return "external" in p ? (
              <a key={p.href} href={p.href} title={p.label} onClick={onPick}>{body}</a>
            ) : (
              <Link key={p.href} href={p.href} aria-current={path === p.href ? "page" : undefined} title={p.label} onClick={onPick}>{body}</Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const message = useToast();
  const version = useStore();
  const ready = isLoaded();
  const toastRef = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  // Di layar lebar sidebar selalu mulai terbuka; lipatan hanya berlaku selama web tidak dimuat ulang.
  const [mini, setMini] = useState(false);

  // Setelan ada di localStorage, jadi isi halaman baru digambar setelah termuat di browser.
  useEffect(() => {
    loadConfig();
    // sudah pernah login di sini: langsung sambung, sesi dicek di belakang
    if (getConfig().managed) connect();
    notify();
    checkSession();
    const unwatch = watchResume();
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", notify);
    return () => {
      unwatch();
      media.removeEventListener("change", notify);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const { theme } = getConfig();
    const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector<HTMLMetaElement>("meta[name=theme-color]")?.setAttribute("content", dark ? "#111613" : "#F0F4E8");
  }, [ready, version]);

  // Ikon tab, ikon layar utama, dan manifest mengikuti logo terpilih.
  useEffect(() => {
    if (!ready) return;
    const { logo, room } = getConfig();
    const src = logo || DEFAULT_LOGO;
    const query = new URLSearchParams({ logo: src, name: room });
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((l) => l.setAttribute("href", src));
    document.querySelector('link[rel="manifest"]')?.setAttribute("href", `/manifest.webmanifest?${query}`);
  }, [ready, version, path]);

  // Popover dibuka ulang tiap pesan supaya toast berada di atas lembar/dialog.
  useEffect(() => {
    const el = toastRef.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [message, ready]);

  const session = getSession();
  if (!ready || (session === "checking" && !getConfig().managed)) return <p className="app mute">Loading…</p>;
  const { room, logo: chosen } = getConfig();
  const logo = chosen || DEFAULT_LOGO;
  if (session === "out") return <Login room={room} logo={logo} />;
  if (session === "guest") return <Guest room={room} logo={logo} />;

  const closeDrawer = () => drawer.current?.close();

  return (
    <div className={`shell${mini ? " mini" : ""}`}>
      <aside className="side">
        <div className="brand">
          <span className="who"><img className="logo" src={logo} alt="" />{room}</span>
          <button type="button" className="tbtn" aria-label={mini ? "Open sidebar" : "Close sidebar"} aria-expanded={!mini} onClick={() => setMini(!mini)}>
            <Icon name={mini ? "menu" : "chevl"} />
          </button>
        </div>
        <Menu path={path} />
      </aside>

      <header className="top">
        <button type="button" className="tbtn" aria-label="Open menu" onClick={() => drawer.current?.showModal()}><Icon name="menu" /></button>
        <img className="logo" src={logo} alt="" />
        <b className="grow">{room}</b>
        <i className={DOT[connection()]} title={connection()} />
      </header>

      <main key={path} className="app enter">{children}</main>

      <dialog ref={drawer} className="drawer" aria-label="Menu" onClick={(e) => e.target === drawer.current && closeDrawer()}>
        <div className="panel">
          <div className="brand">
            <span className="who"><img className="logo" src={logo} alt="" />{room}</span>
            <button type="button" className="tbtn" aria-label="Close menu" onClick={closeDrawer}><Icon name="x" /></button>
          </div>
          <Menu path={path} onPick={closeDrawer} />
        </div>
      </dialog>

      <div ref={toastRef} popover="manual" className={`toast${message ? " show" : ""}`} role="status" aria-live="polite">{message}</div>
    </div>
  );
}
