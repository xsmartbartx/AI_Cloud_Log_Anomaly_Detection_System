import Link from "next/link";
import { GlobalBar } from "@/components/marketing/nexora-chrome";
import { Sidebar, SidebarMenu } from "./nav";

// nexora-app: the NEXORA Console's colours for everything signed in (globals.css). The theme switch is in the NEXORA bar.
export function AppShell({ org, user, owner = false, children }: { org: string; user: string; owner?: boolean; children: React.ReactNode }) {
  return (
    <div className="nexora-app flex min-h-screen flex-col bg-bg text-text">
      <GlobalBar />
      <section aria-label="Linegist" className="sticky top-12 z-40 border-b border-border bg-bg">
        <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
          <SidebarMenu owner={owner} />
          <Link href="/app" className="font-semibold tracking-tight">Linegist</Link>
          <span className="hidden h-5 w-px bg-border sm:block" />
          <span className="hidden min-w-0 truncate text-sm text-muted sm:block">{org}</span>
          <span className="ml-auto min-w-0 truncate text-xs text-muted">{user}</span>
        </div>
      </section>
      <div className="flex flex-1">
        <Sidebar owner={owner} />
        <main id="main" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
