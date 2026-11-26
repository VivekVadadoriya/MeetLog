"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Home", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" },
  { href: "/contacts", label: "People", icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m13 9v-1a4 4 0 0 0-3-3.9M16 3.1a3.5 3.5 0 0 1 0 6.8" },
  { href: "/events", label: "Events", icon: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4" },
];

export function BottomNav() {
  const path = usePathname();
  if (path === "/capture") return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-xl items-center justify-around">
        {items.slice(0, 2).map((i) => (
          <NavItem key={i.href} {...i} active={i.href === "/" ? path === "/" : path.startsWith(i.href)} />
        ))}
        <Link
          href="/capture"
          aria-label="Add person"
          className="-mt-7 flex h-16 w-16 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 active:scale-95"
        >
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </Link>
        {items.slice(2).map((i) => (
          <NavItem key={i.href} {...i} active={path.startsWith(i.href)} />
        ))}
      </div>
    </nav>
  );
}

function NavItem({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`flex w-20 flex-col items-center gap-0.5 py-2 text-xs ${active ? "text-indigo-600 dark:text-indigo-400" : "text-slate-500"}`}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={icon} />
      </svg>
      {label}
    </Link>
  );
}
