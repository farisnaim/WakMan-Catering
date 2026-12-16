export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard/"] },
    sitemap: "https://wakmancatering.vercel.app/sitemap.xml",
  };
}
