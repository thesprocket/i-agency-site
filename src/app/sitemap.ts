import type { MetadataRoute } from "next";
import { NAV } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

/** Страница /privacy добавится сюда, когда политика перестанет быть черновиком. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: SITE_URL, priority: 1 }, ...NAV.map((n) => ({ url: `${SITE_URL}${n.href}`, priority: 0.8 }))];
}
