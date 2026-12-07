import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Services from "@/components/sections/Services";

export const metadata: Metadata = {
  title: "Услуги — I-agency",
  description: "Сайты с 3D и анимацией, Telegram-боты и Mini App, ИИ-ассистенты, интеграции для интернет-магазинов и сопровождение.",
  alternates: { canonical: "/services" },
};

export default function Page() {
  return (
    <PageShell>
      <Services />
    </PageShell>
  );
}
