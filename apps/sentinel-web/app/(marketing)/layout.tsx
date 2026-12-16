import { NexoraFooter, ProductBar } from "@/components/marketing/nexora-chrome";

// The NEXORA top bar with Linegist's own nav under it, as every product page on onenexora.com.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ProductBar />
      <main id="main">{children}</main>
      <NexoraFooter />
    </>
  );
}
