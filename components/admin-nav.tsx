import {
  Activity,
  BookUser,
  FileSpreadsheet,
  Gauge,
  Layers3,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { LogoutButton } from "./logout-button";

const sections = [
  {
    label: "OVERVIEW",
    items: [{ href: "/admin", name: "Dashboard", icon: Gauge }],
  },
  {
    label: "PEOPLE & GROUPS",
    items: [
      { href: "/admin/members", name: "People & roles", icon: BookUser },
      { href: "/admin/groups", name: "Manage Groups", icon: Layers3 },
    ],
  },
  {
    label: "ACTIVITY & SETTINGS",
    items: [
      { href: "/admin/activity", name: "Login Activity", icon: Activity },
      { href: "/admin/audit", name: "Audit Logs", icon: FileSpreadsheet },
      {
        href: "/admin/settings",
        name: "Association Leadership",
        icon: Settings,
        superOnly: true,
      },
    ],
  },
];
export function AdminNav({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  return (
    <aside className="sidebar">
      {sections.map((s) => (
        <div key={s.label}>
          <div className="nav-section">{s.label}</div>
          {s.items
            .filter((i) => !("superOnly" in i && i.superOnly) || isSuperAdmin)
            .map((i) => (
              <Link className="nav-item" href={i.href} key={i.name}>
                <i.icon size={17} />
                {i.name}
              </Link>
            ))}
        </div>
      ))}
      <div style={{ marginTop: 20, padding: "0 8px" }}>
        <LogoutButton />
      </div>
    </aside>
  );
}
export function AdminMobileNav() {
  return (
    <nav className="mobile-nav">
      <Link href="/admin">
        <Gauge size={20} />
        Home
      </Link>
      <Link href="/admin/members">
        <BookUser size={20} />
        People &amp; roles
      </Link>
    </nav>
  );
}
