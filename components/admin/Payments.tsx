"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useAccess } from "./Access";
import { rm } from "@/lib/business.mjs";
export default function Payments({
  invoice,
  refresh,
}: {
  invoice: string;
  refresh: () => void;
}) {
  const { can } = useAccess();
  const [rows, setRows] = useState<
      {
        reference: string;
        amount: number;
        method: string;
        created_at: string;
      }[]
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [refund, setRefund] = useState(false);
  useEffect(() => {
    void supabase
      .from("wm_payments")
      .select("*")
      .eq("invoice_key", invoice)
      .order("created_at")
      .then(({ data, error }) => {
        if (error) setError("Sejarah tidak tersedia.");
        else setRows(data);
      });
  }, [invoice]);
  if (!can("payments.view")) return null;
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const data = new FormData(e.currentTarget);
        const { error } = await supabase.rpc("wm_pay", {
          k: invoice,
          ref: data.get("ref"),
          sen: Math.round(Number(data.get("amount")) * 100) * (refund ? -1 : 1),
          via: data.get("method"),
          original: data.get("original"),
        });
        setBusy(false);
        if (error)
          return setError("Semak rujukan unik, amaun dan baki bayaran asal.");
        refresh();
      }}
    >
      {rows.map((r) => (
        <p key={r.reference} className="break-all border-b py-2">
          {new Date(r.created_at).toLocaleDateString("ms-MY")} · {r.reference} ·{" "}
          {r.method} · {rm(r.amount)}
        </p>
      ))}
      {can("payments.create") && (
        <>
          <p>
            Deposit terdahulu sudah termasuk dalam baki invois. Rekod transaksi
            baharu sahaja.
          </p>
          {can("finance.refund") && (
            <label>
              <input
                type="checkbox"
                checked={refund}
                onChange={(e) => setRefund(e.target.checked)}
              />{" "}
              Bayaran balik
            </label>
          )}
          {refund && (
            <label className="block">
              Bayaran asal
              <select name="original" className="wm-field" required>
                {rows
                  .filter((r) => r.amount > 0)
                  .map((r) => (
                    <option key={r.reference}>{r.reference}</option>
                  ))}
              </select>
            </label>
          )}
          <label className="block">
            Rujukan unik
            <input className="wm-field" name="ref" required maxLength={100} />
          </label>
          <label className="block">
            Amaun (RM)
            <input
              className="wm-field"
              name="amount"
              type="number"
              min=".01"
              step=".01"
              required
            />
          </label>
          <label className="block">
            Kaedah
            <select className="wm-field" name="method">
              <option>DuitNow</option>
              <option>Tunai</option>
              <option>Bank</option>
            </select>
          </label>
          <label className="block">
            <input type="checkbox" required /> Saya telah mengesahkan transaksi
            ini.
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="wm-action">
            Simpan transaksi
          </button>
        </>
      )}
    </form>
  );
}
