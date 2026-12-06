import type { Metadata } from "next";
import PortalShell from "@/components/portal/PortalShell";
import AdminApp from "@/components/portal/AdminApp";

export const metadata: Metadata = {
  title: "Панель администратора — I-agency",
  robots: { index: false, follow: false },
};

/** Админка студии. Данные приходят только через API после проверки сессии админа на сервере. */
export default function Page() {
  return (
    <PortalShell>
      <AdminApp />
    </PortalShell>
  );
}
