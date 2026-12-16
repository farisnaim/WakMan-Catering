import { siteOrigin } from "@/lib/site";
export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/"] },
    sitemap: siteOrigin + "/sitemap.xml",
  };
}
