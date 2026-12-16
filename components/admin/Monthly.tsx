"use client";
import { useState, useEffect } from "react";
import { useAccess } from "./Access";
import { todayMY, rm } from "@/lib/business.mjs";
import { supabase } from "@/lib/supabase";
type Report = {
  profit: number;
  completed: number;
  sales: number;
  ledger: number;
  cost: number;
  outstanding: number;
  requests: number;
  converted: number;
};
export default function Monthly() {
  const { can } = useAccess();
  const [month, setMonth] = useState(todayMY().slice(0, 7)),
    [data, set] = useState<Report>(),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    void supabase
      .rpc("wm_month", { start_day: month + "-01" })
      .then(({ data, error }) => {
        if (current) {
          set(data);
          setFailed(!!error);
        }
      });
    return () => {
      current = false;
    };
  }, [month]);
  return (
    <section className="space-y-4">
      <label className="flex flex-wrap gap-3 items-center justify-between font-bold">
        Prestasi bulanan
        <input
          type="month"
          value={month}
          className="rounded-lg border p-2"
          onChange={(e) => {
            if (e.target.value) {
              set(undefined);
              setMonth(e.target.value);
            }
          }}
        />
      </label>
      {data ? (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              ["Hasil majlis selesai", data.sales],
              ["Kos disahkan", data.cost],
              ["Sumbangan sebelum overhed", data.profit],
              ["Transaksi bersih dalam lejar", data.ledger],
            ]
              .filter(([, v]) => v != null)
              .map(([label, val]) => (
                <article
                  key={label}
                  className="bg-white p-4 border border-slate-200 rounded-2xl"
                >
                  <p className="text-sm">{label}</p>
                  <strong className="text-xl">{rm(val)}</strong>
                </article>
              ))}
          </div>
          <p className="text-sm">
            {data.completed} majlis selesai · {data.converted} daripada{" "}
            {data.requests} pertanyaan ditukar kepada tempahan{" "}
            {data.outstanding != null &&
              " · Baki invois aktif " + rm(data.outstanding)}
          </p>
          {can("finance.export") && (
            <a
              download={"laporan-" + month + ".csv"}
              className="wm-action"
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(
                  Object.entries(data)
                    .map(([k, v]) => k + "," + v)
                    .join("\n"),
                )
              }
            >
              Eksport CSV (sen)
            </a>
          )}
          <p className="text-xs">
            Hasil mengikut tarikh majlis. Lejar mengikut tarikh transaksi, tanpa
            deposit asal. Sumbangan bergantung pada kelengkapan kos.
          </p>
        </>
      ) : (
        <p>{failed ? "Laporan tidak tersedia." : "Memuatkan…"}</p>
      )}
    </section>
  );
}
