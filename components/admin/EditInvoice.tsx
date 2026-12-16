"use client";
import { useState, useRef, useEffect } from "react";
import ServingType from "./ServingType";
import { useAccess } from "./Access";
import { supabase } from "@/lib/supabase";

type Invoice = {
  id: number;
  invoice_number: string;
  serving_type: string | null;
  delivery_fee: number | null;
  total_amount: number;
  deposit_paid: number | null;
  balance_due?: number | null;
  status: string;
};
const sen = (value: number | null | undefined) =>
  Math.round(Number(value ?? 0) * 100);
const money = (value: number) => "RM " + (value / 100).toFixed(2);

export default function EditInvoice({
  invoice: i,
  close,
  saved,
}: {
  invoice: Invoice;
  close: () => void;
  saved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { can } = useAccess();
  const [serving, setServing] = useState(i.serving_type ?? "");
  const [fee, setFee] = useState(String(i.delivery_fee ?? 0));
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const previous = sen(i.total_amount),
    original = sen(i.delivery_fee),
    updated = sen(Number(fee));
  const total = previous - original + updated;
  const changed = updated !== original;
  const legacy =
    changed &&
    i.status === "paid" &&
    (sen(i.deposit_paid) !== previous || sen(i.balance_due) !== 0);
  const paid = legacy ? previous : sen(i.deposit_paid);
  const balance = total - paid;
  const blocked =
    changed && (balance < 0 || (legacy && (!can("staff") || !confirmed)));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || blocked) return;
    setSaving(true);
    setError("");
    const {
      serving_type,
      delivery_fee,
      total_amount,
      deposit_paid,
      balance_due,
      status,
    } = i;
    const { error } = await supabase.rpc("wm_edit_invoice", {
      k: String(i.id),
      serving: serving.trim(),
      fee: Number(fee),
      expected: {
        serving_type,
        delivery_fee,
        total_amount,
        deposit_paid,
        balance_due,
        status,
      },
      confirm_paid: legacy && confirmed,
    });
    setSaving(false);
    if (error) {
      setError(
        error.message.includes("stale invoice")
          ? "Invois telah berubah. Muat semula halaman dan semak angka terkini."
          : error.message.includes("verify payment")
            ? "Rekod bayaran perlu disemak sebelum caj boleh diubah."
            : "Invois gagal disimpan. Semak kebenaran dan cuba lagi.",
      );
      return;
    }
    saved();
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) close();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={submit} className="space-y-4 text-sm">
        <header>
          <h2 id="edit-title" className="font-bold text-lg">
            Edit invois
          </h2>
          <p className="text-slate-500">{i.invoice_number || i.id}</p>
        </header>
        <ServingType value={serving} onChange={setServing} />
        <label className="block text-xs font-bold text-slate-700">
          Caj Penghantaran (RM)
          <input
            type="number"
            required
            min="0"
            max="99999999.99"
            step="0.01"
            value={fee}
            onChange={(e) => {
              setFee(e.target.value);
              setConfirmed(false);
              setError("");
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 p-2 text-sm font-normal"
          />
        </label>
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 tabular-nums">
          <p className="flex justify-between">
            Jumlah asal <span>{money(previous)}</span>
          </p>
          <p className="flex justify-between">
            Jumlah item <span>{money(previous - original)}</span>
          </p>
          <p className="flex justify-between">
            Caj penghantaran <span>{money(updated)}</span>
          </p>
          <p className="flex justify-between border-t border-slate-200 pt-2 font-bold">
            Jumlah invois <span>{money(total)}</span>
          </p>
          {changed && (
            <p className="flex justify-between font-bold text-blue-800">
              Baki baharu <span>{money(balance)}</span>
            </p>
          )}
        </div>
        {changed && balance < 0 ? (
          <p role="alert" className="text-red-700">
            Jumlah baharu kurang daripada bayaran diterima. Semak bayaran balik
            dahulu.
          </p>
        ) : legacy ? (
          <div className="rounded-lg bg-amber-50 p-3 text-amber-900">
            Status invois ini sudah dibayar tetapi rekod lama tidak sepadan.{" "}
            {can("staff") ? (
              <label className="mt-2 block">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />{" "}
                Saya sahkan {money(previous)} telah diterima sepenuhnya.
                Kemaskini amaun dibayar kepada nilai ini dan buka semula baki{" "}
                {money(balance)}.
              </label>
            ) : (
              "Super admin perlu mengesahkan bayaran asal."
            )}
          </div>
        ) : changed && i.status === "paid" ? (
          <p className="text-amber-800">
            Invois akan dibuka semula dengan baki {money(balance)}.
          </p>
        ) : null}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <footer className="flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={close}
            className="px-4 py-2"
          >
            Batal
          </button>
          <button
            disabled={saving || blocked}
            className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Menyimpan…" : "Simpan perubahan"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
