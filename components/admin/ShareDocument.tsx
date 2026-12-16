"use client";
import { siteOrigin } from "@/lib/site";

import { useAccess } from "./Access";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
const names = { quote: "Sebut harga", invoice: "Invois", receipt: "Resit" };
export default function ShareDocument({
  kind,
  id,
  phone,
  message,
}: {
  kind: keyof typeof names;
  id: string;
  phone?: string;
  message?: (url: string) => string;
}) {
  const [url, setUrl] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const { can } = useAccess();
  if (
    !can(
      kind === "quote"
        ? "quotes.edit"
        : kind === "receipt"
          ? "payments.create"
          : "invoices.edit",
    )
  )
    return null;
  async function change(withdraw: boolean) {
    setBusy(true);
    setUrl("");
    setStatus("");
    const { data, error } = await supabase.rpc("wm_share", {
      kind_in: kind,
      key_in: id,
      withdraw,
    });
    setBusy(false);
    if (error || !data)
      return setStatus(
        "Semak dokumen dahulu. Resit memerlukan transaksi yang disahkan.",
      );
    if (withdraw) return setStatus("Pautan tetamu dibatalkan.");
    if (data === "email") {
      setUrl(siteOrigin + "/portal-pelanggan");
      setStatus("Pelanggan e-mel · Log masuk diperlukan.");
      return;
    }
    setUrl(siteOrigin + "/dokumen#" + data);
    setStatus(
      "Sah 7 hari. Sesiapa yang menerima pautan boleh melihat dokumen ini.",
    );
  }
  const target = phone?.replace(/\D/g, "").replace(/^0/, "60");
  return (
    <details className="text-xs font-medium text-left text-slate-800 whitespace-normal">
      <summary className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 cursor-pointer">
        Kongsi {names[kind].toLowerCase()}
      </summary>
      <div className="my-2 p-3 rounded-xl border bg-white space-y-3 max-w-xs">
        <p>
          Pautan tetamu baharu menggantikan pautan sebelumnya untuk dokumen ini.
        </p>
        <button
          type="button"
          className="wm-action"
          disabled={busy}
          onClick={() => change(false)}
        >
          Sediakan pautan
        </button>
        {status && <p role="status">{status}</p>}
        {url && (
          <>
            <input
              className="wm-field"
              aria-label="Pautan dokumen"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              className="underline mr-3"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setStatus("Pautan disalin.");
                } catch {
                  setStatus("Pilih dan salin pautan di atas.");
                }
              }}
            >
              Salin
            </button>
            {target && (
              <a
                className="underline text-emerald-700"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://wa.me/" +
                  target +
                  "?text=" +
                  encodeURIComponent(
                    message ? message(url) : "Resit Wak Man Catering · " + url,
                  )
                }
              >
                Buka WhatsApp
              </a>
            )}
          </>
        )}
        <button
          type="button"
          className="block text-red-700 underline"
          disabled={busy}
          onClick={() => change(true)}
        >
          Batalkan pautan tetamu
        </button>
      </div>
    </details>
  );
}
