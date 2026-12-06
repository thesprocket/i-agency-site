import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // /cases/ — демо-копии сайтов из кейсов: в поиске они дублировали бы оригиналы и путались бы с нашим сайтом.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/cabinet", "/cases/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
