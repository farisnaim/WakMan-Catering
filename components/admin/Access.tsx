"use client";
import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

export type Staff = {
  role: "owner" | "admin" | "pending";
  email: string;
  name: string;
  phone?: string;
  rights: string[];
};
export const Access = createContext<Staff | null>(null);
export const modules: Record<string, [string, string]> = {
  dashboard: ["Dashboard", "v"],
  customers: ["Pelanggan", "vcea"],
  orders: ["Tempahan", "vcea"],
  quotes: ["Sebut harga", "vce"],
  invoices: ["Invois", "vcea"],
  payments: ["Pembayaran & resit", "vca"],
  crew: ["Krew & pramusaji", "vcea"],
  calendar: ["Kalendar", "v"],
  board: ["Kanban", "ve"],
  menu: ["Menu & pakej", "vcea"],
  reviews: ["Testimoni", "vea"],
  notifications: ["Pemberitahuan", "vea"],
};
export const finances: Record<string, string> = {
  sales: "Laporan hasil",
  cost: "Perbelanjaan",
  profit: "Keuntungan & margin",
  export: "Eksport laporan",
  refund: "Kelulusan bayaran balik",
};
export const sections: Record<string, string> = {
  admins: "Pengurusan pentadbir",
  permissions: "Kebenaran akses",
  "activity-logs": "Log aktiviti",
  archive: "Arkib & pemulihan",
  "notification-settings": "Tetapan notifikasi",
  profile: "Profil saya",
};
export function useAccess() {
  const user = useContext(Access);
  const owner = user?.role === "owner";
  const can = (right: string) => owner || !!user?.rights?.includes(right);
  function allowed(url: string) {
    const [root, child] = url.split("?")[0].split("/").slice(1);
    if (
      url === "/dashboard/archive" &&
      user?.rights?.some((r) => r.endsWith(".archive"))
    )
      return true;
    if (owner || url === "/dashboard/profile") return true;
    if (root === "dashboard" && child) {
      const mod: Record<string, string> = {
        menus: "menu",
        testimonials: "reviews",
        waiters: "crew",
        "tetapan-pramusaji": "crew",
      };
      return !!mod[child] && can(mod[child] + ".view");
    }
    return (
      can(root + (child === "new" ? ".create" : ".view")) &&
      (!["board", "calendar"].includes(root) || can("orders.view"))
    );
  }
  return { user, owner, can, allowed };
}
export function Boundary({ children }: { children: React.ReactNode }) {
  const { allowed, user } = useAccess();
  const path = usePathname();
  return allowed(path) ? (
    <div key={user?.email + JSON.stringify(user?.rights)}>{children}</div>
  ) : (
    <section className="bg-white rounded-2xl p-7 space-y-4">
      <h1 className="text-xl font-bold">Akses terhad</h1>
      <p>Pilih modul yang dibenarkan melalui menu.</p>
      <Link href="/dashboard/profile" className="wm-action">
        Profil saya
      </Link>
    </section>
  );
}
export async function archiveRow(entity_: string, id: string | number) {
  const reason_ = prompt("Sebab arkib (sekurang-kurangnya 3 aksara)");
  if (!reason_ || reason_.trim().length < 3) return false;
  const { error } = await supabase.rpc("wm_archive", {
    entity_,
    item_: String(id),
    reason_,
  });
  if (error) alert("Gagal mengarkibkan rekod. Semak kebenaran anda.");
  return !error;
}
