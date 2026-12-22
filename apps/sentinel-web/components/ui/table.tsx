import { cn } from "@/lib/cn";

export function Table({ className, ...rest }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    // relative: a hidden (sr-only) heading is positioned, and would otherwise widen the page.
    <div className="relative overflow-x-auto rounded-lg border border-border">
      <table className={cn("w-full text-left text-sm", className)} {...rest} />
    </div>
  );
}
export const Th = (p: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th scope="col" className="border-b border-border bg-surface px-4 py-2 text-xs font-medium text-muted" {...p} />
);
export const Td = (p: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className="border-b border-border px-4 py-3 last:border-b-0" {...p} />
);
