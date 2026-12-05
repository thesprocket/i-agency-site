"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useRef, type AnchorHTMLAttributes } from "react";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; strength?: number };

/** Ссылка-кнопка (внутренний переход через next/link), которая «притягивается» к курсору. */
export default function Magnetic({ strength = 0.35, children, className, href, ...rest }: Props) {
  const ref = useRef<HTMLAnchorElement>(null);
  const inner = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const label = inner.current;
    if (!el || !label || !window.matchMedia("(pointer: fine)").matches) return;

    const toX = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3.out" });
    const toY = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3.out" });
    const labelX = gsap.quickTo(label, "x", { duration: 0.5, ease: "power3.out" });
    const labelY = gsap.quickTo(label, "y", { duration: 0.5, ease: "power3.out" });

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      toX(dx * strength);
      toY(dy * strength);
      labelX(dx * strength * 0.4);
      labelY(dy * strength * 0.4);
    };
    const onLeave = () => {
      toX(0);
      toY(0);
      labelX(0);
      labelY(0);
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [strength]);

  return (
    <Link ref={ref} href={href} className={className} {...rest}>
      <span ref={inner} className="inline-flex items-center gap-2">
        {children}
      </span>
    </Link>
  );
}
