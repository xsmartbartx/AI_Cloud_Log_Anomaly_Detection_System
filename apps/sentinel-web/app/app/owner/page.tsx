import Link from "next/link";
import { EmptyState, StatTile } from "@/components/ui/card";
import { Table, Th, Td } from "@/components/ui/table";
import { n } from "@/components/app/format";
import { getDb } from "@/lib/db";
import { OWNER_PAGE_SIZE, ownerOrgs, ownerOverview, requireOwner } from "@/lib/owner";

export const metadata = { title: "All organizations · Linegist", robots: { index: false } };

export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ q?: string; offset?: string }> }) {
  const owner = await requireOwner();
  const { q = "", offset: rawOffset = "0" } = await searchParams;
  const offset = Math.max(0, Number.parseInt(rawOffset, 10) || 0);
  const db = await getDb();
  const overview = await ownerOverview(db, owner);
  const orgs = await ownerOrgs(db, owner, q, offset);
  const page = (o: number) => `/app/owner?${new URLSearchParams({ ...(q ? { q } : {}), offset: String(o) })}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl">All organizations</h1>
        <p className="mt-1 text-sm text-muted">Read-only. Every view here is recorded in the owner audit trail.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile label="Organizations" value={n(overview.organizations)} />
        <StatTile label="People" value={n(overview.people)} />
        <StatTile label="Active API keys" value={n(overview.activeKeys)} />
        <StatTile label="Scans this month" value={n(overview.scansThisMonth)} />
      </div>
      {overview.plans.length > 0 && <p className="text-sm text-muted">Plans: {overview.plans.map((p) => `${p.plan} ${p.count}`).join(" · ")}</p>}
      <form className="flex max-w-md gap-2" action="/app/owner">
        <label htmlFor="owner-q" className="sr-only">Search organizations</label>
        <input id="owner-q" name="q" type="search" defaultValue={q} placeholder="Name, organization id or member email"
          className="h-10 flex-1 rounded-md border border-border bg-bg px-3 text-sm" />
        <button className="h-10 rounded-md border border-border px-4 text-sm font-semibold hover:bg-canvas">Search</button>
      </form>
      {orgs.items.length === 0 ? (
        <EmptyState title={q ? "No matching organizations" : "No organizations yet"} body={q ? "Try another search." : "Organizations appear the first time someone signs in."} />
      ) : (
        <Table>
          <thead><tr><Th>Organization</Th><Th>Plan</Th><Th>Members</Th><Th>Scans this month</Th><Th>Created</Th></tr></thead>
          <tbody>
            {orgs.items.map((o) => (
              <tr key={o.id}>
                <Td>
                  <Link className="text-link underline" href={`/app/owner/${o.id}`}>{o.name}</Link>
                  {o.clerkOrgId !== o.name && <span className="block font-mono text-xs text-muted">{o.clerkOrgId}</span>}
                </Td>
                <Td className="capitalize">{o.plan}</Td><Td>{n(o.members)}</Td><Td>{n(o.scansThisMonth)}</Td>
                <Td>{o.createdAt.toISOString().slice(0, 10)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {orgs.total > OWNER_PAGE_SIZE && (
        <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
          {offset > 0 && <Link className="text-link underline" href={page(Math.max(0, offset - OWNER_PAGE_SIZE))}>Previous</Link>}
          <span className="text-muted">{offset + 1}–{Math.min(offset + OWNER_PAGE_SIZE, orgs.total)} of {orgs.total}</span>
          {offset + OWNER_PAGE_SIZE < orgs.total && <Link className="text-link underline" href={page(offset + OWNER_PAGE_SIZE)}>Next</Link>}
        </nav>
      )}
    </div>
  );
}
