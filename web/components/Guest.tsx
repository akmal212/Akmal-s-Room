"use client";
/* eslint-disable @next/next/no-img-element */
// Password dimatikan dan belum sign in: hanya bisa print.
import { usePathname } from "next/navigation";
import { useState } from "react";
import Icon from "./Icon";
import Login from "./Login";
import PrintOffline from "./PrintOffline";

export default function Guest({ room, logo }: { room: string; logo: string }) {
  const [signingIn, setSigningIn] = useState(false);
  const offline = usePathname() === "/print";
  if (signingIn) return <Login room={room} logo={logo} onBack={() => setSigningIn(false)} />;
  return (
    <main className="app login enter">
      <img className="logo big" src={logo} alt="" />
      <h1>{room}</h1>
      <div className="guest">
        {offline ? <PrintOffline /> : <a className="btn p w" href="/api/print/open"><Icon name="printer" />Print</a>}
        <button type="button" className="btn w" onClick={() => setSigningIn(true)}>Owner sign in</button>
      </div>
    </main>
  );
}
