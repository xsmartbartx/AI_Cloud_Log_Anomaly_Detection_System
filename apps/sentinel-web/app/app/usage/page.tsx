import { Card, QuotaMeter } from "@/components/ui/card";
import { PricingTable } from "@/components/marketing/pricing-table";
import { requireCtx } from "@/lib/auth";
import { consoleBillingUrl } from "@/lib/core-plan";
import { store } from "@/lib/store";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Usage and plan · Linegist" };

export default async function Usage() {
  const u = await (await store()).usage();
  const ctx = await requireCtx();
  // Without an organization the user has a personal workspace (keyed by user id), which NEXORA does not bill.
  const personal = !ctx.org.clerkOrgId.startsWith("org_");
  const billing = consoleBillingUrl();
  return (
    <div className="space-y-6">
      <PageHeader title="Usage and plan" />
      <Card className="max-w-xl p-4">
        <QuotaMeter used={u.used} limit={u.limit} />
        <p className="mt-3 text-xs text-muted">{u.plan.name} plan · period {u.period} (UTC). Resets on the first of the month.</p>
      </Card>
      <section>
        <h2 className="text-lg">Change plan</h2>
        {personal ? (
          <p className="mt-1 text-sm text-muted">
            Plans belong to an organization. Create or switch to one in NEXORA, then choose its plan in the Console.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">
            Linegist is billed with your other NEXORA products in the Console. Buy, change or cancel a plan there; it
            applies here within a minute.{" "}
            <a href={billing} className="font-semibold text-link underline">Open billing in the Console</a>
          </p>
        )}
        <PricingTable currentPlan={u.plan.id} buyHref={personal ? undefined : billing} />
      </section>
    </div>
  );
}
