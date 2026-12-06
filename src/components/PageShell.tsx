"use client";

import { useRef } from "react";
import Header from "@/components/Header";
import Footer from "@/components/sections/Footer";
import { useReveal } from "@/components/sections/useReveal";

/** Обёртка внутренних страниц: шапка, появление блоков при скролле и футер. */
export default function PageShell({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  return (
    <div ref={root} className="page relative">
      <Header />
      <main className="pt-20 md:pt-24">{children}</main>
      <Footer />
    </div>
  );
}
