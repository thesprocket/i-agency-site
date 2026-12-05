import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Process from "@/components/sections/Process";

export const metadata: Metadata = {
  title: "Процесс — I-agency",
  description: "Пять шагов от брифа до запуска сайта.",
};

export default function Page() {
  return (
    <PageShell>
      <Process />
    </PageShell>
  );
}
