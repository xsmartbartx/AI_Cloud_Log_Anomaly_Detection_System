import { ScanForm } from "@/components/app/scan-form";
import { store } from "@/lib/store";
import { requireCtx } from "@/lib/auth";
import { can } from "@/lib/authz";
import { sampleLog } from "@/lib/sample";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "New scan · Linegist" };

export default async function NewScan() {
  const [{ member }, u] = await Promise.all([requireCtx(), store().then((s) => s.usage())]);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="New scan" description={`${(u.limit - u.used).toLocaleString("en-US")} scans left this month.`} />
      <ScanForm sample={sampleLog()} exhausted={u.used >= u.limit} canIgnore={can(member.role, "rules:write")} />
    </div>
  );
}
