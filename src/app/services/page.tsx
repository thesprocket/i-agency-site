import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Services from "@/components/sections/Services";

export const metadata: Metadata = {
  title: "Услуги — I-agency",
  description: "Лендинги, корпоративные сайты, интернет-магазины, 3D и интерактив, редизайн и поддержка.",
  alternates: { canonical: "/services" },
};

export default function Page() {
  return (
    <PageShell>
      <Services />
    </PageShell>
  );
}
