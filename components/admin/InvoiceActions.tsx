"use client";
import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAccess } from "./Access";

const labels = {
  cancel: "Batalkan invois",
  archive: "Arkib",
  delete: "Padam kekal",
};
type Action = keyof typeof labels;
const notices = {
  cancel:
    "Invois kekal dalam senarai dengan status Dibatalkan. Baki tidak lagi dituntut. Tempahan asal tidak berubah.",
  archive:
    "Invois akan disembunyikan. Hanya Super Admin boleh memulihkannya melalui Arkib & pemulihan. Lejar bayaran tidak berubah.",
  delete:
    "Invois akan dipadam daripada pangkalan data dan tidak boleh dipulihkan. Tempahan asal dan log tindakan kekal.",
};
type Invoice = {
  id: number;
  invoice_number: string;
  status: string;
  total_amount: number;
  balance_due?: number | null;
  deposit_paid: number | null;
  customers: { customer_name: string } | null;
};
export default function InvoiceActions({
  invoice: i,
  done,
}: {
  invoice: Invoice;
  done: (message: string) => void;
}) {
  const { owner, can } = useAccess();
  const dialog = useRef<HTMLDialogElement>(null);
  const [action, setAction] = useState<Action>("archive");
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const number = i.invoice_number || "#INV-" + i.id;
  const blocked =
    action !== "archive" &&
    (!["unpaid", "pending", "overdue", "cancelled"].includes(i.status) ||
      Number(i.deposit_paid) !== 0 ||
      Number(i.balance_due ?? i.total_amount) !== Number(i.total_amount));
  const invalid =
    blocked ||
    reason.trim().length < 3 ||
    (action === "delete" &&
      (!i.invoice_number?.trim() || confirmation !== i.invoice_number));
  function open(a: Action) {
    setReason("");
    setConfirmation("");
    setError("");
    setAction(a);
    dialog.current?.showModal();
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error: failure } = await supabase.rpc("wm_invoice_action", {
        k: String(i.id),
        action_: action,
        reason_: reason.trim(),
        expected_number: number,
        expected_status: i.status,
        expected_total: i.total_amount,
        confirmation: action === "delete" ? confirmation : null,
      });
      if (failure) {
        setError(
          failure.message.includes("payment protected")
            ? "Tindakan disekat. Semak deposit, baki dan sejarah transaksi invois ini."
            : failure.message.includes("stale invoice")
              ? "Rekod berubah. Tutup dan muat semula halaman dahulu."
              : failure.message.includes("forbidden")
                ? "Akses tidak dibenarkan."
                : "Tindakan gagal. Semak kebenaran dan konfigurasi pangkalan data.",
        );
        return;
      }
      dialog.current?.close();
      done(
        number +
          " " +
          {
            archive: "telah diarkibkan.",
            cancel: "telah dibatalkan.",
            delete: "telah dipadam kekal.",
          }[action],
      );
    } catch {
      setError(
        "Sambungan terputus. Muat semula dan semak rekod sebelum mencuba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  const button = "px-2.5 py-1.5 font-bold text-xs rounded-lg border";
  return (
    <>
      {can("invoices.edit") && i.status !== "cancelled" && (
        <button
          type="button"
          className={button + " border-amber-200 bg-amber-50 text-amber-900"}
          onClick={() => open("cancel")}
        >
          Batalkan
        </button>
      )}
      {can("invoices.archive") && (
        <button
          type="button"
          className={button + " border-slate-200 bg-slate-50 text-slate-700"}
          onClick={() => open("archive")}
        >
          Arkib
        </button>
      )}
      {owner && (
        <button
          type="button"
          className={button + " border-rose-200 bg-rose-50 text-rose-700"}
          onClick={() => open("delete")}
        >
          Padam kekal
        </button>
      )}
      <dialog
        ref={dialog}
        aria-label={labels[action]}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-5 text-left text-sm whitespace-normal shadow-xl backdrop:bg-slate-950/60"
      >
        <form className="space-y-4 text-slate-800" onSubmit={submit}>
          <h2 className="text-xl font-bold">{labels[action]}</h2>
          <div className="rounded-xl bg-slate-50 p-3 break-words">
            <strong>{number}</strong>
            <p>{i.customers?.customer_name}</p>RM{" "}
            {Number(i.total_amount).toFixed(2)} · {i.status}
          </div>
          {blocked ? (
            <p role="alert" className="text-rose-800">
              Tindakan disekat kerana status, deposit atau baki invois. Semak
              rekod bayaran dahulu.
            </p>
          ) : action === "delete" && !i.invoice_number?.trim() ? (
            <p>Invois tanpa nombor tidak boleh dipadam kekal.</p>
          ) : (
            <>
              <p>{notices[action]} Pautan tetamu sedia ada akan dibatalkan.</p>
              <label className="block font-semibold">
                Sebab tindakan
                <textarea
                  required
                  maxLength={500}
                  minLength={3}
                  className="wm-field mt-1 font-normal"
                  placeholder="Sekurang-kurangnya 3 aksara"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              {action === "delete" && (
                <label className="block font-semibold">
                  Taip {number} untuk mengesahkan
                  <input
                    className="wm-field mt-1 font-normal"
                    required
                    autoComplete="off"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                  />
                  <span className="block text-xs mt-2 text-rose-700">
                    Invois yang pernah mempunyai transaksi tidak boleh dipadam
                    kekal.
                  </span>
                </label>
              )}
            </>
          )}
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => dialog.current?.close()}
            >
              Tutup
            </button>
            <button
              disabled={busy || invalid}
              className={
                "rounded-lg px-4 py-2 font-semibold text-white disabled:opacity-40 " +
                (action === "delete" ? "bg-rose-700" : "bg-slate-900")
              }
            >
              {busy ? "Memproses…" : labels[action]}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
