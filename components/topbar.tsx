"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  Home,
  KeyRound,
  Menu,
  RefreshCw,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { LogoutButton } from "./logout-button";
import { ThemeToggle } from "./theme-toggle";

export function Topbar({
  name,
  role,
  phone,
  memberLogout,
  staffLeaderView,
}: {
  name: string;
  role: string;
  phone?: string;
  memberLogout?: () => Promise<void>;
  staffLeaderView?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!refreshing) return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 280;
    const timer = window.setTimeout(() => window.location.reload(), delay);
    return () => window.clearTimeout(timer);
  }, [refreshing]);
  const admin = role === "Super Admin" || role === "Admin";
  const superAdmin = role === "Super Admin";
  const home = staffLeaderView ? "/leader?view=own" : admin ? "/admin" : memberLogout ? "/association" : "/dashboard";
  return (
    <>
      <header className="topbar">
        <Link className="top-brand" href={home}>
          <span className="mini-mark">P83</span>
          <span>PASCAL 83</span>
        </Link>
        <div className="top-actions">
          <ThemeToggle inline />
          <button type="button" className="header-menu-button" aria-label="Refresh page" title="Refresh page" disabled={refreshing}
            onClick={() => setRefreshing(true)}><RefreshCw size={18} className={refreshing ? "refresh-rotating" : undefined} aria-hidden="true" /></button>
          <button
            className="header-menu-button"
            onClick={() => setOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>
      {open && (
        <div
          className="menu-backdrop"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setOpen(false)
          }
        >
          <aside className="feature-menu">
            <div className="feature-menu-head">
              <div>
                <span className="eyebrow">{role}</span>
                <h2>{name}</h2>
                {phone && <p className="menu-phone">{phone}</p>}
              </div>
              <button
                className="header-menu-button"
                onClick={() => setOpen(false)}
                aria-label="Close navigation menu"
              >
                <X size={22} />
              </button>
            </div>
            <nav>
              <Link href={home} onClick={() => setOpen(false)}>
                <Home size={19} /> Dashboard
              </Link>
              {staffLeaderView && <Link href="/admin" onClick={() => setOpen(false)}><Home size={19} /> Admin dashboard</Link>}
              <button aria-expanded={accountOpen} onClick={() => setAccountOpen((value) => !value)}><UserRound size={19} /> My account</button>
              {accountOpen && <div className="account-details"><div><span>Name</span><strong>{name}</strong></div><div><span>Mobile number</span><strong>{phone || "Not available"}</strong></div><div><span>Role</span><strong>{role}</strong></div></div>}
              {role !== "Member" && <Link href="/account/pin" onClick={() => setOpen(false)}><KeyRound size={19} /> Change PIN</Link>}
              {admin && (
                <>
                  <Link href="/admin/members" onClick={() => setOpen(false)}>
                    <Users size={19} /> People &amp; roles
                  </Link>
                  <Link href="/leader" onClick={() => setOpen(false)}>
                    <Users size={19} /> Leader workspace
                  </Link>
                  {superAdmin && (
                    <a href="/admin/import">
                      <FileSpreadsheet size={19} /> Import Excel &amp; replace roster
                    </a>
                  )}
                  {superAdmin && (
                    <a href="/admin/settings">
                      <Settings size={19} /> Association Leadership
                    </a>
                  )}
                </>
              )}
            </nav>
            <div style={{ marginTop: "auto" }}>
              {memberLogout ? <form action={memberLogout}><button className="button button-ghost">Log out</button></form> : <LogoutButton />}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
