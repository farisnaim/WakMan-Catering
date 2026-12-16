"use client";
import { useAccess } from "./Access";
import Logistics from "./Logistics";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
const kinds = {
  task: "Tugasan",
  crew: "Krew & elaun",
  supply: "Bahan",
  equipment: "Peralatan",
  cost: "Kos lain",
  reminder: "Peringatan",
};
type Entry = {
  id: string;
  kind: keyof typeof kinds;
  label: string;
  amount: number;
  done: boolean;
  due: string;
};
export default function EventOps({
  id,
  sales,
  onReserved,
}: {
  id: string;
  sales: number;
  onReserved: () => void;
}) {
  const { can } = useAccess();
  const [rows, setRows] = useState<Entry[]>([]),
    [change, setChange] = useState(0),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [reservation, setReservation] = useState(""),
    [versions, setVersions] = useState<
      {
        id: number;
        created_at: string;
        snapshot: { total_price: number; notes: string };
      }[]
    >([]);
  const revenue = Math.round(sales * 100),
    cost = rows.reduce((n, r) => n + Number(r.amount), 0),
    actual = rows.reduce((n, r) => n + (r.done ? Number(r.amount) : 0), 0);
  useEffect(() => {
    let active = true;
    async function load() {
      const [entries, booking, quotes] = await Promise.all([
        supabase
          .from("wm_entries")
          .select("*")
          .eq("order_key", id)
          .order("created_at"),
        supabase
          .from("wm_reservations")
          .select("*")
          .eq("order_key", id)
          .maybeSingle(),
        supabase
          .from("wm_versions")
          .select("*")
          .eq("order_key", id)
          .order("created_at", { ascending: false }),
      ]);
      if (!active) return;
      if (entries.error || booking.error || quotes.error) {
        setNotice("Gagal memuatkan rekod operasi.");
        return;
      }
      setRows(entries.data);
      setReservation(
        booking.data
          ? booking.data.day + " · " + booking.data.guests + " pax"
          : "",
      );
      setVersions(quotes.data);
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, change]);
  async function save(
    action: PromiseLike<{ error: unknown }>,
    form?: HTMLFormElement,
  ) {
    setBusy(true);
    const result = await action;
    setBusy(false);
    if (result.error)
      return setNotice(
        "Gagal menyimpan. Semak tarikh, kapasiti, status dan butiran.",
      );
    if (form?.elements.namedItem("pax")) onReserved();
    setNotice("Disimpan.");
    form?.reset();
    setChange((n) => n + 1);
  }
  return (
    <details className="p-5 bg-white border border-slate-200 rounded-2xl text-sm space-y-4">
      <summary className="font-bold cursor-pointer">
        Operasi majlis · {reservation || "Belum ditempah"} ·{" "}
        {rows.filter((r) => !r.done).length} tugasan terbuka
      </summary>
      <p role="status">{notice}</p>
      <form
        className="grid sm:grid-cols-3 gap-3 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save(
            supabase.rpc("wm_reserve", {
              k: id,
              n: Number(f.get("pax")),
              reason: f.get("reason"),
            }),
            e.currentTarget,
          );
        }}
      >
        <label>
          Tetamu
          <input
            className="wm-field"
            required
            type="number"
            min="1"
            name="pax"
          />
        </label>
        <label>
          Rujukan deposit / sebab pengecualian
          <input className="wm-field" name="reason" required maxLength={120} />
        </label>
        <button className="wm-action" disabled={busy}>
          Sahkan slot majlis
        </button>
      </form>
      {reservation && (
        <Logistics
          id={id}
          day={reservation.slice(0, 10)}
          refresh={() => setChange((n) => n + 1)}
        />
      )}
      {can("finance.cost") && (
        <div className="grid sm:grid-cols-3 gap-3 bg-slate-950 text-white rounded-xl p-4">
          <p>
            Kos dirancang
            <br />
            {rm(cost)}
          </p>
          <p>
            Kos selesai
            <br />
            {rm(actual)}
          </p>
          {can("finance.profit") && (
            <p>
              Anggaran sumbangan
              <br />
              {rm(revenue - cost)}{" "}
              {revenue > 0
                ? "(" + (((revenue - cost) * 100) / revenue).toFixed(1) + "%)"
                : ""}
            </p>
          )}
        </div>
      )}
      <p>
        Sebelum overhed. Tandakan selesai hanya selepas kos disahkan. Masukkan
        amaun sekali sahaja.
      </p>
      {Object.entries(kinds).map(([kind, title]) => {
        const items = rows.filter((r) => r.kind === kind);
        return items.length ? (
          <section key={kind}>
            <strong>{title}</strong>
            {items.map((r) => (
              <label key={r.id} className="block border-b py-3 break-words">
                <input
                  disabled={busy || r.label.startsWith("Elaun · ")}
                  type="checkbox"
                  checked={r.done}
                  onChange={() =>
                    void save(
                      supabase
                        .from("wm_entries")
                        .update({ done: !r.done })
                        .eq("id", r.id),
                    )
                  }
                />{" "}
                {r.label} · {rm(r.amount)} {r.due}
              </label>
            ))}
          </section>
        ) : null;
      })}
      <form
        className="grid sm:grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save(
            supabase.from("wm_entries").insert({
              order_key: id,
              label: f.get("label"),
              kind: f.get("kind"),
              amount: Math.round(Number(f.get("amount")) * 100),
              due: f.get("due") || null,
            }),
            e.currentTarget,
          );
        }}
      >
        <label>
          Kategori
          <select className="wm-field" name="kind">
            {Object.entries(kinds).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Butiran & penanggungjawab
          <input className="wm-field" name="label" required maxLength={180} />
        </label>
        <label>
          Kos (RM)
          <input
            className="wm-field"
            name="amount"
            type="number"
            min="0"
            step=".01"
            defaultValue="0"
          />
        </label>
        <label>
          Tarikh akhir
          <input className="wm-field" name="due" type="date" />
        </label>
        <button className="wm-action" disabled={busy}>
          Tambah rekod
        </button>
      </form>
      <details>
        <summary>Sejarah sebut harga ({versions.length})</summary>
        {versions.map((v) => (
          <p key={v.id}>
            #{v.id} · {new Date(v.created_at).toLocaleString("ms-MY")} ·{" "}
            {rm(v.snapshot.total_price * 100)} · {v.snapshot.notes}
          </p>
        ))}
      </details>
    </details>
  );
}
