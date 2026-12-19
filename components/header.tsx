"use client";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "./app-provider";
export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Sherpa Cycling home">
      <span className="brand-mark">
        S<span>/</span>
      </span>
      <span>
        SHERPA<small>CYCLING COACHING</small>
      </span>
    </Link>
  );
}
export function Header() {
  const { accountsAvailable, user, openAuth, logout, notify } = useApp();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <header>
      <Brand />
      <button
        className="menu-toggle"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="main-nav"
        onClick={() => setOpen(!open)}
      >
        <span />
        <span />
        <span />
      </button>
      <nav
        id="main-nav"
        aria-label="Main navigation"
        className={open ? "open" : ""}
      >
        {[
          ["approach", "The approach"],
          ["plans", "Coaching plans"],
          ["coach", "Your coach"],
          ["faq", "FAQs"],
        ].map(([id, text]) => (
          <Link href={"/#" + id} key={id} onClick={() => setOpen(false)}>
            {text}
          </Link>
        ))}
      </nav>
      {accountsAvailable && (
        <div id="account-nav">
          {user ? (
            <>
              <button
                className="text-button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await logout();
                  } catch (e) {
                    notify((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Log out
              </button>
              <Link className="button small" href="/dashboard">
                {user.role === "admin" ? "Coach workspace" : "My rider space"}
              </Link>
            </>
          ) : (
            <>
              <button className="text-button" onClick={() => openAuth("login")}>
                Log in
              </button>
              <button className="button small" onClick={() => openAuth()}>
                Start your journey
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
