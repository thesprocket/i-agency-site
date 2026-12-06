import Header from "@/components/Header";

/** Обёртка админки и кабинета: шапка сайта, мягкий свет сверху, без большого футера. */
export default function PortalShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="page relative">
      <Header />
      <main className="portal">
        <div className="portal-wrap">{children}</div>
      </main>
    </div>
  );
}
