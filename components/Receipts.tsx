"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
export default function Receipts({ invoice }: { invoice: string }) {
  const [rows, set] = useState<
    { created_at: string; amount: number; reference: string; method: string }[]
  >([]);
  useEffect(() => {
    let current = true;
    void supabase.rpc("wm_receipts", { k: invoice }).then(({ data }) => {
      if (current) set(data ?? []);
    });
    return () => {
      current = false;
    };
  }, [invoice]);
  return rows.length ? (
    <section className="text-sm space-y-2 break-words">
      <h2 className="font-bold">Resit transaksi disahkan</h2>
      {rows.map((r) => (
        <p key={r.reference}>
          {new Date(r.created_at).toLocaleDateString("ms-MY", {
            timeZone: "Asia/Kuala_Lumpur",
          })}{" "}
          · {r.reference} · {r.method} · {rm(r.amount)}
        </p>
      ))}
    </section>
  ) : null;
}
