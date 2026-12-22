import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, StatTile } from "@/components/ui/card";
import { Table, Th, Td } from "@/components/ui/table";
import { ago, n } from "@/components/app/format";
import { getDb } from "@/lib/db";
import { ownerOrg, requireOwner } from "@/lib/owner";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Organization · Linegist", robots: { index: false } };

export default async function OwnerOrgPage({ params }: { params: Promise<{ orgId: string }> }) {
  const owner = await requireOwner();
  const { orgId } = await params;
  const data = await ownerOrg(await getDb(), owner, orgId);
  if (!data) notFound();
  const { org } = data;

  return (
    <div className="space-y-6">
      <Link href="/app/owner" className="text-sm text-link underline">← All organizations</Link>
      <PageHeader
        title={org.name}
        description={<>Read-only · <span className="font-mono">{org.clerkOrgId}</span> · created {org.createdAt.toISOString().slice(0, 10)}</>}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Plan" value={org.plan.charAt(0).toUpperCase() + org.plan.slice(1)} note={org.complimentary ? "complimentary" : org.paidUntil ? `paid until ${org.paidUntil.toISOString().slice(0, 10)}` : "no subscription"} />
        <StatTile label="Scans, last 30 days" value={n(data.last30.scans)} note={`${n(data.last30.flagged)} lines flagged`} />
        <StatTile label="Keeps samples" value={org.retainSamples ? "Yes" : "No"} />
      </div>
      <section className="space-y-3">
        <h2 className="text-lg">Members</h2>
        <Table>
          <thead><tr><Th>Email</Th><Th>Role</Th><Th>Joined</Th></tr></thead>
          <tbody>{data.members.map((m) => <tr key={m.email}><Td>{m.email}</Td><Td className="capitalize">{m.role}</Td><Td>{ago(m.createdAt.toISOString())}</Td></tr>)}</tbody>
        </Table>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg">API keys</h2>
        {data.keys.length === 0 ? <Card className="p-4 text-sm text-muted">No keys.</Card> : (
          <Table>
            <thead><tr><Th>Name</Th><Th>Prefix</Th><Th>Last used</Th><Th>State</Th></tr></thead>
            <tbody>{data.keys.map((k) => <tr key={k.prefix + k.name}><Td>{k.name}</Td><Td className="font-mono">{k.prefix}…</Td>
              <Td>{k.lastUsedAt ? ago(k.lastUsedAt.toISOString()) : "never"}</Td><Td>{k.revoked ? "Revoked" : "Active"}</Td></tr>)}</tbody>
          </Table>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg">Scans per month</h2>
        {data.usage.length === 0 ? <Card className="p-4 text-sm text-muted">No scans yet.</Card> : (
          <Table>
            <thead><tr><Th>Month (UTC)</Th><Th>Scans</Th></tr></thead>
            <tbody>{data.usage.map((u) => <tr key={u.period}><Td>{u.period}</Td><Td>{n(u.scans)}</Td></tr>)}</tbody>
          </Table>
        )}
      </section>
    </div>
  );
}
