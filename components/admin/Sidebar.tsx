"use client";

import { sections, useAccess } from "./Access";
import Image from "next/image";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface NavItem {
  label: string;
  href: string;
  icon: string;
  badge?: number;
}

interface NavGroup {
  groupName: string;
  items: NavItem[];
}

export default function AdminSidebar() {
  const { allowed } = useAccess();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Tarik jumlah notifikasi belum dibaca dari Supabase
  async function fetchUnreadCount() {
    try {
      const { count, error } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("is_read", false);

      if (!error && count !== null) {
        setUnreadCount(count);
      }
    } catch (err) {
      console.error("Gagal menarik jumlah notifikasi:", err);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(fetchUnreadCount);

    // Sediakan langganan real-time Supabase untuk jadual notifications
    const channel = supabase
      .channel("sidebar-notifications-count")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          void Promise.resolve().then(fetchUnreadCount);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Susunan Menu Navigasi (Termasuk Menu Pemberitahuan Baru)
  const NAVIGATION_GROUPS: NavGroup[] = [
    {
      groupName: "Utama",
      items: [
        { label: "Dashboard", href: "/dashboard", icon: "📊" },
        {
          label: "Pemberitahuan",
          href: "/notifications",
          icon: "🔔",
          badge: unreadCount,
        },
        { label: "Kalendar Majlis", href: "/calendar", icon: "📅" },
        { label: "Papan Kanban", href: "/board", icon: "📋" },
      ],
    },
    {
      groupName: "Pengurusan Tempahan & Quotation",
      items: [
        { label: "List Tempahan & Quotation", href: "/orders", icon: "📦" },
        { label: " + Tempahan & Quotation", href: "/orders/new", icon: "➕" },
      ],
    },
    {
      groupName: "Pengurusan Krew",
      items: [
        { label: "Senarai Pramusaji", href: "/dashboard/waiters", icon: "👥" },
      ],
    },
    {
      groupName: "Pelanggan & Kewangan",
      items: [
        { label: "Senarai Pelanggan", href: "/customers", icon: "👥" },
        { label: "Daftar Pelanggan", href: "/customers/new", icon: "👤" },
        { label: "Invois & Resit", href: "/invoices", icon: "🧾" },
        { label: "Bina Invois", href: "/invoices/new", icon: "📝" },
      ],
    },
    {
      groupName: "Kandungan",
      items: [
        {
          label: "Tetapan Laman Utama",
          href: "/dashboard/laman-utama",
          icon: "🏠",
        },
        { label: "Menu & pakej", href: "/dashboard/menus", icon: "🍽️" },
        { label: "Testimoni", href: "/dashboard/testimonials", icon: "⭐" },
        {
          label: "Tetapan pramusaji",
          href: "/dashboard/tetapan-pramusaji",
          icon: "📋",
        },
      ],
    },
    {
      groupName: "Tetapan sistem",
      items: Object.entries(sections).map(([k, label]) => ({
        label,
        href: "/dashboard/" + k,
        icon: "◇",
      })),
    },
  ];

  return (
    <>
      {/* Butang Menu Burger Terapung */}
      <button
        onClick={() => setIsOpen(true)}
        aria-label="Buka menu"
        aria-expanded={isOpen}
        className="fixed top-6 left-6 sm:top-7 sm:left-7 z-40 p-2.5 bg-slate-800 rounded-xl text-amber-300 hover:bg-slate-700 transition cursor-pointer"
        title="Buka Menu"
      >
        <svg
          className="w-5 h-5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 6h16M4 12h16M4 18h16"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Latar Malap (Backdrop Overlay) */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 transition-opacity"
        />
      )}

      {/* Container Utama Sidebar */}
      <aside
        inert={!isOpen}
        className={`fixed top-0 left-0 h-full bg-slate-950 text-white shadow-2xl z-50 transition-transform duration-300 ease-in-out w-72 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 flex flex-col h-full justify-between overflow-y-auto">
          <div>
            {/* Header Sidebar */}
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
              <Link
                href="/dashboard"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3"
              >
                <Image
                  width={96}
                  height={96}
                  src="/favicon.svg"
                  alt="Logo"
                  className="w-10 h-10 object-contain"
                />
                <div>
                  <h1 className="font-black text-white text-sm leading-tight">
                    WakMan Catering
                  </h1>
                  <p className="text-[10px] text-slate-300 font-medium">
                    Panel Kawalan Admin
                  </p>
                </div>
              </Link>
              <button
                onClick={() => setIsOpen(false)}
                aria-label="Tutup menu"
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 transition active:scale-95 cursor-pointer"
                title="Tutup Menu"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Menu Navigasi */}
            <div className="space-y-6">
              {NAVIGATION_GROUPS.filter((g) =>
                g.items.some((i) => allowed(i.href)),
              ).map((group, idx) => (
                <div key={idx}>
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mb-2 px-2">
                    {group.groupName}
                  </p>
                  <nav className="flex flex-col gap-1">
                    {group.items
                      .filter((i) => allowed(i.href))
                      .map((item) => {
                        const isActive = pathname === item.href;

                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            aria-current={isActive ? "page" : undefined}
                            onClick={() => setIsOpen(false)}
                            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                              isActive
                                ? "bg-amber-400 text-slate-950 border border-amber-300 shadow-xs font-bold"
                                : "text-slate-200 hover:bg-slate-800 hover:text-white"
                            }`}
                          >
                            <div className="flex items-center gap-3 whitespace-nowrap">
                              <span className="text-base">{item.icon}</span>
                              <span>{item.label}</span>
                            </div>

                            {/* Lencana Angka Notifikasi jika ada */}
                            {item.badge !== undefined && item.badge > 0 && (
                              <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {item.badge > 99 ? "99+" : item.badge}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                  </nav>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="mt-6 rounded-xl bg-slate-800 hover:bg-slate-700 p-3 font-semibold text-sm"
            onClick={() => supabase.auth.signOut({ scope: "local" })}
          >
            Log keluar
          </button>
        </div>
      </aside>
    </>
  );
}
