"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import Estimate from "@/components/Estimate";
import { supabase } from "@/lib/supabase";

import { type Extra } from "@/components/admin/Extras";
interface MenuPackage {
  wm_extras?: Extra[];
  id: number;
  name: string;
  description: string | null;
  price_per_pax: number;
  minimum_pax: number;
  items: string[] | null;
  images: string[] | null;
  is_active: boolean;
}

export default function MenuPage() {
  const [packages, setPackages] = useState<MenuPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIndexes, setActiveImageIndexes] = useState<{
    [key: number]: number;
  }>({});
  const [selectedImage, setSelectedImage] = useState<{
    src: string;
    alt: string;
  } | null>(null);

  const whatsappNumber = "601158681035";

  useEffect(() => {
    if (!selectedImage) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedImage(null);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [selectedImage]);

  async function fetchPackages() {
    try {
      const { data, error } = await supabase
        .from("menu_packages")
        .select("*")
        .eq("is_active", true)
        .order("id", { ascending: true });

      if (error) throw error;

      if (data) {
        setPackages(data);
        const initialIndexes: { [key: number]: number } = {};
        data.forEach((pkg) => {
          initialIndexes[pkg.id] = 0;
        });
        setActiveImageIndexes(initialIndexes);
      }
    } catch (err) {
      console.error("Ralat mengambil pakej menu:", err);
    } finally {
      setLoading(false);
    }
  }

  const handlePrevImage = (packageId: number, maxImages: number) => {
    setActiveImageIndexes((prev) => ({
      ...prev,
      [packageId]: (prev[packageId] - 1 + maxImages) % maxImages,
    }));
  };

  const handleNextImage = (packageId: number, maxImages: number) => {
    setActiveImageIndexes((prev) => ({
      ...prev,
      [packageId]: (prev[packageId] + 1) % maxImages,
    }));
  };

  const formatRM = (val: number) => {
    return new Intl.NumberFormat("ms-MY", {
      style: "currency",
      currency: "MYR",
    }).format(val || 0);
  };

  useEffect(() => {
    void Promise.resolve().then(fetchPackages);
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 space-y-12">
      {/* HEADER SECTION */}
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-widest text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
          Senarai Sajian
        </span>
        <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight">
          Pakej Katering Wak Man
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto">
          Pilih pakej sajian yang bersesuaian dengan bilangan tetamu dan konsep
          majlis anda.
        </p>
      </div>

      {packages.length > 1 && (
        <details className="p-5 rounded-2xl bg-slate-900">
          <summary className="cursor-pointer font-bold">
            Bandingkan pakej
          </summary>
          {packages.map((p) => (
            <a
              key={p.id}
              className="flex flex-wrap justify-between border-t border-slate-700 py-3 gap-3"
              href={"#pakej-" + p.id}
            >
              {p.name}{" "}
              <span>
                {formatRM(p.price_per_pax)} / pax · Min. {p.minimum_pax}
              </span>
            </a>
          ))}
        </details>
      )}
      {loading ? (
        <div className="text-center py-20 text-slate-400 text-xs animate-pulse">
          Memuatkan pakej menu...
        </div>
      ) : packages.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/60 border border-slate-800 rounded-3xl text-slate-400 text-xs">
          Tiada pakej menu dipaparkan buat masa ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {packages.map((pkg) => {
            const images =
              pkg.images && pkg.images.length > 0
                ? pkg.images
                : ["/favicon.svg"];
            const currentImgIndex = activeImageIndexes[pkg.id] || 0;
            const itemsList = Array.isArray(pkg.items) ? pkg.items : [];

            const tempahanMsg = encodeURIComponent(
              `Assalamualaikum Wakman Catering, saya berminat untuk membuat tempahan ${pkg.name}.`,
            );
            const bookingUrl = `https://wa.me/${whatsappNumber}?text=${tempahanMsg}`;

            return (
              <div
                key={pkg.id}
                id={"pakej-" + pkg.id}
                style={{ scrollMarginTop: 100 }}
                className="min-w-0 only:md:col-span-2 only:xl:col-span-3 only:max-w-2xl only:mx-auto w-full bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden flex flex-col justify-between hover:border-amber-500/40 transition shadow-xl"
              >
                <div>
                  {/* CAROUSEL GAMBAR */}
                  <div className="relative aspect-video bg-slate-950 overflow-hidden group">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedImage({
                          src: images[currentImgIndex],
                          alt: pkg.name,
                        })
                      }
                      className="block w-full h-full cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
                      aria-label={`Lihat gambar ${pkg.name} dalam paparan penuh`}
                    >
                      <Image
                        width={1200}
                        height={800}
                        sizes="(min-width: 768px) 50vw, 100vw"
                        loading="lazy"
                        unoptimized={
                          !String(images[currentImgIndex]).startsWith(
                            (process.env.NEXT_PUBLIC_SUPABASE_URL || "") +
                              "/storage/v1/object/public/",
                          )
                        }
                        src={images[currentImgIndex]}
                        alt={pkg.name}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        onError={(e) => {
                          e.currentTarget.removeAttribute("srcset");
                          e.currentTarget.src = "/favicon.svg";
                        }}
                      />
                    </button>

                    {images.length > 1 && (
                      <>
                        <button
                          aria-label="Gambar sebelumnya"
                          onClick={() => handlePrevImage(pkg.id, images.length)}
                          className="absolute left-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center text-xs font-bold transition "
                        >
                          ‹
                        </button>
                        <button
                          aria-label="Gambar seterusnya"
                          onClick={() => handleNextImage(pkg.id, images.length)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center text-xs font-bold transition "
                        >
                          ›
                        </button>
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                          {images.map((_, idx) => (
                            <div
                              key={idx}
                              className={`w-1.5 h-1.5 rounded-full ${
                                idx === currentImgIndex
                                  ? "bg-amber-400"
                                  : "bg-white/40"
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* KANDUNGAN PAKEJ */}
                  <div className="p-6 space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-white">
                        {pkg.name}
                      </h3>
                      {pkg.description && (
                        <p className="text-xs text-slate-400 mt-1">
                          {pkg.description}
                        </p>
                      )}
                    </div>

                    <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800/80 flex items-baseline justify-between">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider block">
                          Harga
                        </span>
                        <span className="text-lg font-black text-amber-400">
                          {formatRM(pkg.price_per_pax)}
                        </span>
                        <span className="text-xs text-slate-400"> / pax</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider block">
                          Min. Tempahan
                        </span>
                        <span className="text-xs font-bold text-slate-200">
                          {pkg.minimum_pax} Pax
                        </span>
                      </div>
                    </div>

                    {itemsList.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          Menu Hidangan:
                        </span>
                        <ul className="space-y-1.5 text-xs text-slate-400">
                          {itemsList.map((item, idx) => (
                            <li key={idx} className="flex items-center gap-2">
                              <span className="text-amber-400 font-bold">
                                ✓
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* BUTTON CTA */}
                <div className="p-5 pt-0 space-y-3">
                  <Estimate pkg={pkg} />
                  <a
                    href={bookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-amber-500/10 flex items-center justify-center gap-2 transition"
                  >
                    <span>💬</span> Tanya di WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`Paparan penuh gambar ${selectedImage.alt}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedImage(null);
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedImage(null)}
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-3xl text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
            aria-label="Tutup paparan gambar"
            autoFocus
          >
            ×
          </button>
          <Image
            width={1200}
            height={800}
            sizes="(min-width: 768px) 50vw, 100vw"
            unoptimized={
              !String(selectedImage.src).startsWith(
                (process.env.NEXT_PUBLIC_SUPABASE_URL || "") +
                  "/storage/v1/object/public/",
              )
            }
            src={selectedImage.src}
            alt={selectedImage.alt}
            className="max-h-[90vh] max-w-full rounded-lg object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
