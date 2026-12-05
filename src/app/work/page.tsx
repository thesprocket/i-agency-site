import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Work from "@/components/sections/Work";

export const metadata: Metadata = {
  title: "Кейсы — I-agency",
  description: "Проекты студии I-agency.",
};

export default function Page() {
  return (
    <PageShell>
      <Work />
    </PageShell>
  );
}
