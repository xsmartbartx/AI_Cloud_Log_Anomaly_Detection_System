"use client";
import { Building2, Gauge, History, KeyRound, LayoutDashboard, ListChecks, Menu, ScanLine, Settings, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

const GROUPS = [
  { title: null, items: [
    { href: "/app", label: "Overview", icon: LayoutDashboard },
    { href: "/app/scan", label: "New scan", icon: ScanLine },
    { href: "/app/scans", label: "History", icon: History },
    { href: "/app/rules", label: "Rules", icon: ListChecks },
  ] },
  { title: "Organization", items: [
    { href: "/app/usage", label: "Usage and plan", icon: Gauge },
    { href: "/app/keys", label: "API keys", icon: KeyRound },
    { href: "/app/settings", label: "Settings", icon: Settings },
  ] },
];
// Only for the platform owner (the layout decides; the owner pages check again and 404 for anyone else).
const OWNER_GROUP = { title: "Platform owner", items: [{ href: "/app/owner", label: "All organizations", icon: Building2 }] };

function AppNav({ owner, onNavigate }: { owner: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  // /app is the start of every other path, so only the exact page counts for it.
  const isCurrent = (href: string) => path === href || (href !== "/app" && path.startsWith(`${href}/`));
  return (
    <nav aria-label="App" className="flex flex-col gap-6">
      {(owner ? [...GROUPS, OWNER_GROUP] : GROUPS).map((g) => (
        <div key={g.title ?? ""}>
          {g.title && <p className="px-3 pb-1.5 text-xs text-muted">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((n) => {
              const active = isCurrent(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                      active ? "bg-accent-subtle text-link" : "text-muted hover:bg-canvas hover:text-text",
                    )}
                  >
                    <n.icon size={18} strokeWidth={1.6} aria-hidden /> {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The nav down the left side, from `lg` up. It stays put under the two bars while the page scrolls. */
export function Sidebar({ owner }: { owner: boolean }) {
  return (
    <aside aria-label="Sidebar" className="hidden w-60 shrink-0 border-r border-border lg:block">
      <div className="sticky top-[6.5rem] max-h-[calc(100vh-6.5rem)] overflow-y-auto px-3 py-6">
        <AppNav owner={owner} />
      </div>
    </aside>
  );
}

/** The same nav below `lg`. A native modal dialog: the browser keeps focus inside, closes it on Escape and returns focus. */
export function SidebarMenu({ owner }: { owner: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  // Widening the window past `lg` shows the sidebar; a menu left open would sit on top of it.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const onChange = () => { if (wide.matches) dialog.current?.close(); };
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  return (
    <>
      <button
        type="button"
        aria-label="Open menu"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className="grid size-9 shrink-0 place-items-center rounded-md border border-border text-muted hover:bg-canvas hover:text-text lg:hidden"
      >
        <Menu size={16} aria-hidden />
      </button>
      <dialog ref={dialog} aria-label="Menu" className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 text-text backdrop:bg-black/40">
        {/* Everything beside the panel closes the menu. Keyboards have Escape and the button below. */}
        <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0 cursor-default" onClick={close} />
        <div className="relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-border bg-bg px-3 py-4">
          <button
            type="button"
            aria-label="Close menu"
            onClick={close}
            className="mb-4 grid size-9 shrink-0 place-items-center self-end rounded-md text-muted hover:bg-canvas hover:text-text"
          >
            <X size={16} aria-hidden />
          </button>
          <AppNav owner={owner} onNavigate={close} />
        </div>
      </dialog>
    </>
  );
}
