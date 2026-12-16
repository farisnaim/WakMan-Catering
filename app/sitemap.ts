export default function sitemap() {
  return ["/", "/menu", "/testimoni", "/sertai-kami"].map((path) => ({
    url: "https://wakmancatering.vercel.app" + path,
  }));
}
