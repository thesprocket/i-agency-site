import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Contact from "@/components/sections/Contact";

export const metadata: Metadata = {
  title: "Контакты — I-agency",
  description: "Обсудим ваш проект: пройдите короткий квиз или напишите нам в Telegram и на почту.",
  alternates: { canonical: "/contact" },
};

export default function Page() {
  return (
    <PageShell>
      <Contact />
    </PageShell>
  );
}
