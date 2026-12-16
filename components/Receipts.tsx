"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import DocumentView, {
  type DocumentData,
  type Transaction,
} from "./DocumentView";

export default function Receipts({
  invoice,
  doc,
}: {
  invoice: string;
  doc: DocumentData;
}) {
  const [rows, set] = useState<Transaction[]>([]),
    [receipt, show] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    void supabase.rpc("wm_receipts", { k: invoice }).then(({ data, error }) => {
      if (!current) return;
      fail(!!error);
      set(
        (data ?? []).map(
          (r: {
            created_at: string;
            amount: number;
            method: string;
            reference: string;
          }) => ({
            time: r.created_at,
            sen: r.amount,
            method: r.method,
            reference: r.reference,
          }),
        ),
      );
    });
    return () => {
      current = false;
    };
  }, [invoice]);
  const display = receipt && rows.length > 0;
  return (
    <DocumentView
      doc={
        display
          ? {
              kind: "receipt",
              number: doc.number,
              name: doc.name,
              phone: doc.phone,
              address: doc.address,
              event: doc.event,
              time: doc.time,
              venue: doc.venue,
              po: doc.po,
              transactions: rows,
            }
          : doc
      }
      action={
        error ? (
          <span role="status">Resit tidak dapat dimuatkan</span>
        ) : rows.length > 0 ? (
          <button onClick={() => show(!receipt)}>
            {display
              ? "Kembali ke invois"
              : "Lihat resit (" + rows.length + ")"}
          </button>
        ) : null
      }
    />
  );
}
