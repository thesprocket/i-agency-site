import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Process from "@/components/sections/Process";

export const metadata: Metadata = {
  title: "Процесс — I-agency",
  description: "Как мы делаем сайт: пять шагов от брифа до запуска — прототип, дизайн, разработка и сроки каждого этапа.",
  alternates: { canonical: "/process" },
};

export default function Page() {
  return (
    <PageShell>
      <Process />
    </PageShell>
  );
}
