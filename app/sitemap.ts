import { siteOrigin } from "@/lib/site";
export default function sitemap() {
  return ["/", "/menu", "/testimoni", "/sertai-kami"].map((path) => ({
    url: siteOrigin + path,
  }));
}
