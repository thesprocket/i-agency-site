import type { MetadataRoute } from "next";
import { NAV } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, priority: 1 },
    ...NAV.map((n) => ({ url: `${SITE_URL}${n.href}`, priority: 0.8 })),
    { url: `${SITE_URL}/privacy`, priority: 0.2 },
  ];
}
