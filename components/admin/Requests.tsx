"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm, todayMY } from "@/lib/business.mjs";
import { useRouter } from "next/navigation";
import Link from "next/link";
type Enquiry = {
  ref: string;
  contact: string;
  day: string;
  slot: string;
  mobile: string;
  package_name: string;
  guests: number;
  venue: string;
  notes: string;
  expected: number;
};
export default function Requests() {
  const router = useRouter();
  const [rows, setRows] = useState<Enquiry[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [tasks, setTasks] = useState<
      { id: string; order_key: string; label: string; due: string }[]
    >([]);
  useEffect(() => {
    let active = true;
    async function load() {
      const [requests, entries] = await Promise.all([
        supabase
          .from("wm_requests")
          .select("*")
          .is("order_key", null)
          .eq("closed", false)
          .order("day"),
        supabase
          .from("wm_entries")
          .select("id,label,order_key,due")
          .eq("done", false)
          .lte("due", todayMY())
          .order("due"),
      ]);
      if (!active) return;
      if (requests.error || entries.error)
        setError("Gagal memuatkan tugasan. Semak sambungan dan migrasi.");
      setRows(requests.data ?? []);
      setTasks(entries.data ?? []);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  async function convert(ref: string) {
    setBusy(true);
    const { data, error } = await supabase.rpc("wm_convert", {
      request_id: ref,
    });
    if (error || !data) {
      setError("Gagal mencipta tempahan. Cuba lagi.");
      setBusy(false);
      return;
    }
    router.push("/orders/" + data);
  }
  return (
    <section className="rounded-2xl bg-slate-950 text-white p-5 space-y-3">
      <h2 className="font-bold text-lg">Perlu tindakan</h2>
      {error && <p role="alert">{error}</p>}
      <details open={rows.length > 0}>
        <summary className="text-amber-300 cursor-pointer">
          Pertanyaan baharu ({rows.length})
        </summary>
        {rows.map((r) => (
          <article
            key={r.ref}
            className="border-t border-slate-700 py-4 mt-3 space-y-2 break-words"
          >
            <strong>
              {r.day} · {r.slot} · {r.contact}
            </strong>
            <p>
              {r.package_name} · {r.guests} pax · {rm(r.expected)} · {r.venue}
            </p>
            <p>{r.notes}</p>
            <small>{r.ref}</small>
            <div className="flex flex-wrap items-center gap-4">
              <button
                className="wm-action"
                disabled={busy}
                onClick={() => convert(r.ref)}
              >
                Cipta tempahan
              </button>
              <a
                href={
                  "https://wa.me/" +
                  r.mobile.slice(1) +
                  "?text=" +
                  encodeURIComponent(
                    "Salam " + r.contact + ", berkenaan pertanyaan " + r.ref,
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp ↗
              </a>
              <Link href="/calendar">Semak kalendar</Link>
            </div>
          </article>
        ))}
      </details>
      <details>
        <summary className="cursor-pointer">
          Tugasan hari ini & tertunggak ({tasks.length})
        </summary>
        {tasks.map((t) => (
          <Link
            className="block py-2"
            key={t.id}
            href={"/orders/" + t.order_key}
          >
            {t.due} · #{t.order_key} · {t.label} →
          </Link>
        ))}
      </details>
    </section>
  );
}
