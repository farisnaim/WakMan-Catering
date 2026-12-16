"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
type Doc = {
  kind: "invoice" | "quote" | "receipt";
  number: string;
  name: string;
  day?: string;
  expiry?: string;
  due?: string;
  status?: string;
  delivery?: number;
  paid: number;
  balance: number;
  total: number;
  items: { name: string; price: number; qty: number; total?: number }[];
  transactions?: {
    time: string;
    method: string;
    reference: string;
    sen: number;
  }[];
};
const price = (v: number) => rm(Math.round(Number(v) * 100));
export default function Document() {
  const [doc, set] = useState<Doc | null>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    async function load() {
      const ticket = location.hash.slice(1);
      if (!/^[a-f0-9]{64}$/.test(ticket)) {
        set(null);
        return;
      }
      const { data, error } = await supabase.rpc("wm_guest", { ticket });
      if (current) {
        fail(!!error);
        set(data ?? null);
      }
    }
    void load();
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => {
      current = false;
      window.removeEventListener("hashchange", reload);
    };
  }, []);
  if (!doc)
    return (
      <main className="max-w-md mx-auto py-20 px-6">
        <h1 className="text-2xl font-bold mb-3">Wak Man Catering</h1>
        <p role="status">
          {doc === undefined
            ? "Memuatkan dokumen…"
            : error
              ? "Tidak dapat memuatkan dokumen. Cuba lagi."
              : "Pautan tidak sah atau telah tamat. Minta pautan baharu daripada Wak Man Catering."}
        </p>
      </main>
    );
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-10 print:p-0">
      <article className="rounded-2xl border-t-8 border-amber-400 p-5 sm:p-10 bg-white text-slate-900 space-y-6 break-words">
        <header>
          <p className="tracking-widest font-bold text-sm text-amber-800">
            WAK MAN CATERING
          </p>
          <h1 className="text-3xl font-black mt-2">
            {
              {
                quote: "Sebut harga",
                invoice: "Invois",
                receipt: "Resit bayaran",
              }[doc.kind]
            }
          </h1>
          <p className="font-mono">{doc.number}</p>
        </header>
        <p>{doc.name}</p>
        {doc.day && (
          <p>
            {doc.kind === "quote" ? "Tarikh majlis" : "Tarikh invois"} ·{" "}
            {doc.day}
          </p>
        )}
        {doc.expiry && <p>Sah sehingga {doc.expiry}</p>}
        {doc.due && <p>Bayar sebelum {doc.due}</p>}
        {doc.items.map((i, n) => (
          <div
            key={n}
            className="border-b py-3 flex flex-wrap justify-between gap-3"
          >
            <div>
              <strong>{i.name}</strong>
              <p>
                {i.qty} × {price(i.price)}
              </p>
            </div>
            <strong>{price(i.total ?? i.qty * i.price)}</strong>
          </div>
        ))}
        {doc.kind === "receipt" ? (
          doc.transactions?.map((t) => (
            <div key={t.reference} className="border-t py-3">
              <p>
                {new Date(t.time).toLocaleString("ms-MY", {
                  timeZone: "Asia/Kuala_Lumpur",
                })}{" "}
                · {t.method}
              </p>
              <p>{t.reference}</p>
              <strong>{rm(t.sen)}</strong>
            </div>
          ))
        ) : (
          <>
            {!!doc.delivery && <p>Penghantaran · {price(doc.delivery)}</p>}
            <p className="text-xl font-bold">Jumlah · {price(doc.total)}</p>
            {doc.kind === "invoice" && (
              <>
                <p>Dibayar · {price(doc.paid)}</p>
                <p>
                  {doc.balance < 0 ? "Kredit" : "Baki"} ·{" "}
                  {price(Math.abs(doc.balance ?? doc.total - doc.paid))}
                </p>
                <p>Status · {doc.status}</p>
              </>
            )}
          </>
        )}
        <footer className="border-t pt-4 text-sm">
          Wak Man Catering · 019-9147010
        </footer>
      </article>
      <button
        className="wm-action mt-5 print:hidden"
        onClick={() => window.print()}
      >
        Cetak / Simpan PDF
      </button>
    </main>
  );
}
