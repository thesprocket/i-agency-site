import type { Metadata } from "next";
import PortalShell from "@/components/portal/PortalShell";
import CabinetApp from "@/components/portal/CabinetApp";

export const metadata: Metadata = {
  title: "Кабинет клиента — I-agency",
  robots: { index: false, follow: false },
};

/** Кабинет клиента: ход работ, а после сдачи — аналитика сайта. Данные отдаёт API после проверки сессии. */
export default function Page() {
  return (
    <PortalShell>
      <CabinetApp />
    </PortalShell>
  );
}
