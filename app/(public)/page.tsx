import { readMedia, mediaUrl, defaults } from "@/lib/homeMedia";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { siteOrigin } from "@/lib/site";

const title = "Wak Man Catering | Katering Kenduri di Banting & Kuala Langat";
const description =
  "Tempah katering untuk kenduri, perkahwinan dan majlis korporat di Banting dan seluruh Kuala Langat, Selangor. Bandingkan pakej dan kira anggaran harga mengikut bilangan tetamu.";

export const metadata = {
  verification: { google: "XRq-sWyxO7YgtKJozgNHQYwwIT1f03rCm1eQuJHdxP4" },
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    url: "/",
    type: "website",
    locale: "ms_MY",
    siteName: "Wak Man Catering",
    images: ["/icon.png"],
  },
};

const business = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": siteOrigin + "/#business",
      name: "Wak Man Catering",
      alternateName: "Wakman Catering",
      url: siteOrigin + "/",
      logo: siteOrigin + "/icon.png",
      telephone: "+601158681035",
      email: "wakmancatering@gmail.com",
    },
    {
      "@type": "Service",
      serviceType: "Katering kenduri, perkahwinan dan majlis korporat",
      provider: { "@id": siteOrigin + "/#business" },
      areaServed: {
        "@type": "AdministrativeArea",
        name: "Kuala Langat, Selangor, Malaysia",
      },
      url: siteOrigin + "/menu",
    },
    {
      "@type": "WebSite",
      name: "Wak Man Catering",
      alternateName: "Wakman Catering",
      url: siteOrigin + "/",
      inLanguage: "ms-MY",
      publisher: { "@id": siteOrigin + "/#business" },
    },
  ],
};
export const dynamic = "force-dynamic";
export default async function Home() {
  const [menu, reviews, media] = await Promise.all([
    supabase
      .from("menu_packages")
      .select("id,name,price_per_pax,minimum_pax,images")
      .eq("is_active", true)
      .order("price_per_pax")
      .limit(3),
    supabase
      .from("testimonials")
      .select("comment,customer_name")
      .eq("is_approved", true)
      .order("created_at", { ascending: false })
      .limit(1),
    readMedia(),
  ]);
  const packages = menu.data ?? [],
    first = packages[0],
    photo =
      mediaUrl(media.data?.hero) ||
      packages.find((p) => p.images?.length)?.images[0],
    review = reviews.data?.[0];
  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-7 sm:pt-14 space-y-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(business).replace(/</g, "\\u003c"),
        }}
      />
      <section className="grid md:grid-cols-2 items-center gap-7 md:gap-12">
        <div className="space-y-5">
          <p className="text-amber-400 text-xs font-bold uppercase tracking-[.18em]">
            Kenduri · Perkahwinan · Korporat
          </p>
          <h1 className="text-4xl sm:text-5xl xl:text-6xl leading-[1.08] tracking-tight font-black">
            Katering majlis di{" "}
            <span className="text-amber-400">Kuala Langat.</span>
          </h1>
          <p className="text-slate-300">
            Wak Man Catering menyediakan hidangan untuk kenduri, perkahwinan dan
            majlis korporat di Banting dan seluruh daerah Kuala Langat,
            Selangor.{" "}
            {first
              ? "Bermula RM" +
                Number(first.price_per_pax).toFixed(2) +
                " seorang · Minimum " +
                first.minimum_pax +
                " tetamu untuk " +
                first.name
              : "Rancang sajian mengikut bilangan tetamu dan bajet anda."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link className="wm-action" href="/menu">
              Lihat pakej & kira harga →
            </Link>
            <a
              className="border border-slate-600 rounded-xl p-3 font-semibold"
              href="https://wa.me/601158681035"
            >
              WhatsApp kami
            </a>
          </div>
          <Link
            href="/portal-pelanggan"
            className="inline-block text-sm underline underline-offset-4 text-slate-300"
          >
            Semak invois pelanggan
          </Link>
        </div>
        <figure className="relative rounded-[2rem] overflow-hidden bg-slate-900 aspect-[5/4]">
          <Image
            width={1200}
            height={800}
            sizes="(min-width: 768px) 50vw, 100vw"
            unoptimized={
              process.env.NODE_ENV === "development" ||
              !String(photo || "/favicon.svg").startsWith(
                (process.env.NEXT_PUBLIC_SUPABASE_URL || "") +
                  "/storage/v1/object/public/",
              )
            }
            loading="eager"
            src={photo || "/favicon.svg"}
            alt={photo ? "Sajian Wak Man Catering" : "Wak Man Catering"}
            className={
              photo
                ? "w-full h-full object-cover"
                : "w-full h-full object-contain p-16"
            }
          />
        </figure>
      </section>
      {packages.length > 0 && (
        <section>
          <h2 className="text-2xl font-bold mb-4">Pilihan pakej</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {packages.map((p) => (
              <Link
                href={"/menu#pakej-" + p.id}
                key={p.id}
                className="only:sm:col-span-3 flex flex-wrap justify-between items-center gap-3 p-6 rounded-2xl border border-slate-700 bg-slate-900 hover:border-amber-400"
              >
                <strong>{p.name}</strong>
                <span className="text-amber-400">
                  RM{Number(p.price_per_pax).toFixed(2)} / pax · Min.{" "}
                  {p.minimum_pax} →
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="grid md:grid-cols-2 gap-8 items-start">
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">Suasana majlis</h2>
          <video
            className="rounded-2xl bg-black w-full aspect-video max-h-[28rem]"
            poster={mediaUrl(media.data?.poster) || defaults().poster}
            controls
            playsInline
            preload="none"
            src={mediaUrl(media.data?.video) || defaults().video}
            aria-label="Persediaan majlis Wak Man Catering"
          />
        </div>
        <div className="space-y-6">
          {review && (
            <blockquote className="p-6 bg-amber-400/10 rounded-2xl text-lg break-words">
              “{review.comment}”
              <Link
                href="/testimoni"
                className="block mt-3 text-sm text-amber-300"
              >
                {review.customer_name} · Lihat ulasan →
              </Link>
            </blockquote>
          )}
          <h2 className="text-2xl font-bold">Soalan lazim</h2>
          {[
            [
              "Bagaimana saya semak tarikh?",
              "Pilih pakej dan berikan tarikh, masa serta kawasan majlis. Kami akan menyemak kekosongan sebelum mengesahkan tempahan.",
            ],
            [
              "Adakah penghantaran termasuk?",
              "Kalkulator menunjukkan harga makanan. Caj penghantaran dan tambahan akan disahkan dalam sebut harga.",
            ],
            [
              "Boleh ubah menu?",
              "Nyatakan pilihan hidangan dan keperluan diet semasa membuat pertanyaan. Kami akan menyemak pilihan bersama anda.",
            ],
          ].map(([q, a]) => (
            <details className="border-b border-slate-700 pb-4" key={q}>
              <summary className="cursor-pointer font-semibold">{q}</summary>
              <p className="mt-3 text-slate-300">{a}</p>
            </details>
          ))}
          <Link className="block text-amber-300" href="/sertai-kami">
            Sertai krew pramusaji →
          </Link>
        </div>
      </section>
    </div>
  );
}
