import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, EmptyState } from "@/components/ui/card";
import { FindingRow } from "@/components/ui/finding";
import { n } from "@/components/app/format";
import { store } from "@/lib/store";
import { requireCtx } from "@/lib/auth";
import { can } from "@/lib/authz";
import { PageHeader } from "@/components/ui/page-header";

export default async function ScanDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ member }, scan] = await Promise.all([requireCtx(), store().then((s) => s.getScan(id))]);
  if (!scan) notFound();
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader
        title={<>Scan <span className="font-mono">{scan.id}</span></>}
        description={<>{n(scan.lineCount)} lines · {scan.flaggedCount} flagged · {scan.durationMs} ms · via {scan.source}</>}
      />
      {scan.findings === null ? (
        <EmptyState
          title="Findings were not kept"
          body="Linegist does not store log text by default, so only counts are saved. Turn on retention to keep findings for new scans."
          action={<Link className="text-sm text-link underline" href="/app/settings">Open Settings</Link>}
        />
      ) : scan.findings.length === 0 ? (
        <EmptyState title="Nothing stood out" body="No rule matched and no line looked unusual in this sample." />
      ) : (
        <Card><ul>{scan.findings.map((f) => <FindingRow key={f.rank} f={f} canIgnore={can(member.role, "rules:write")} />)}</ul></Card>
      )}
    </div>
  );
}
