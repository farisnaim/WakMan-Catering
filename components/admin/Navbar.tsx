"use client";

import { useAccess } from "./Access";
import Image from "next/image";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import NotificationBell from "@/components/NotificationBell";

export default function AdminNavbar() {
  const { can } = useAccess();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [isVisible, setIsVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY > lastScrollY && currentScrollY > 60) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }

      setLastScrollY(currentScrollY);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [lastScrollY]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/orders?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  return (
    // Ditambah padding p-3 sm:p-4 di sekeliling header untuk elak bertindih
    <header
      className={`fixed top-0 left-0 right-0 z-30 p-3 sm:p-4 transition-transform duration-300 ease-in-out ${
        isVisible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="px-3 sm:px-5 bg-slate-950 border border-slate-800 shadow-md rounded-2xl">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & Penjenamaan */}
          <div className="flex items-center gap-3 pl-12">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <Image
                width={96}
                height={96}
                src="/favicon.svg"
                alt="Logo"
                className="w-8 h-8 object-contain"
              />
              <div className="hidden sm:block">
                <span className="font-extrabold text-sm text-white tracking-wide block leading-none">
                  WAKMAN
                </span>
                <span className="text-[10px] text-amber-300 font-semibold uppercase tracking-wider">
                  Catering Admin
                </span>
              </div>
            </Link>
          </div>

          {/* Bar Carian Global */}
          {can("orders.view") && (
            <form
              onSubmit={handleSearch}
              className="flex-1 min-w-0 max-w-xs md:max-w-md"
            >
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400 text-xs">
                  🔍
                </span>
                <input
                  aria-label="Carian"
                  type="text"
                  placeholder="Cari ID (#), nama, telefon..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-4 py-1.5 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-slate-900 transition"
                />
              </div>
            </form>
          )}

          {can("notifications.view") && <NotificationBell />}

          {can("invoices.view") && (
            <Link
              href="https://quotation-maker.wakman.app/"
              aria-label="Buat Sebut Harga Awal"
              title="Quote"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-700 bg-slate-800 text-lg transition hover:border-amber-400 hover:bg-slate-700"
            >
              📃
            </Link>
          )}

          {/* Indikator Status & Profil */}
          <div className="hidden sm:flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-full">
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                {process.env.NODE_ENV === "development"
                  ? "Pembangunan"
                  : "Pentadbir"}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-gray-200">
              <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-900 text-xs font-black shadow-xs">
                WM
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
