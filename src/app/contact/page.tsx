import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Contact from "@/components/sections/Contact";

export const metadata: Metadata = {
  title: "Контакты — I-agency",
  description: "Обсудим ваш проект: оставьте заявку или напишите нам.",
};

export default function Page() {
  return (
    <PageShell>
      <Contact />
    </PageShell>
  );
}
