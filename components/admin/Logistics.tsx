"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
const states = {
  invited: "Dijemput",
  accepted: "Hadir dijangka",
  declined: "Menolak",
  present: "Hadir",
  paid: "Dibayar",
};
type Shift = { id: string; worker: string; state: keyof typeof states };
type Stock = { resource: string; available: number; unit: string };
export default function Logistics({
  id,
  day,
  refresh,
}: {
  id: string;
  day: string;
  refresh: () => void;
}) {
  const [staff, setStaff] = useState<{ id: string; full_name: string }[]>([]),
    [shifts, setShifts] = useState<Shift[]>([]),
    [stock, setStock] = useState<Stock[]>([]),
    [allocated, setAllocated] = useState<
      { resource: string; quantity: number }[]
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);
  const [recipe, setRecipe] = useState({ qty: 0, pax: 1, waste: 0, pack: 1 });
  useEffect(() => {
    let active = true;
    async function load() {
      const [people, assigned, resources, booked] = await Promise.all([
        supabase
          .from("waiter_applications")
          .select("id,full_name")
          .eq("status", "shortlisted"),
        supabase.from("wm_shifts").select("*").eq("order_key", id),
        supabase.from("wm_resources").select("*"),
        supabase.from("wm_allocations").select("*").eq("order_key", id),
      ]);
      if (!active) return;
      if (people.error || assigned.error || resources.error || booked.error) {
        setError("Data logistik tidak tersedia.");
        return;
      }
      setStaff(people.data);
      setShifts(assigned.data);
      setStock(resources.data);
      setAllocated(booked.data);
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, revision]);
  async function save(action: PromiseLike<{ error: unknown }>) {
    setBusy(true);
    setError("");
    const { error } = await action;
    setBusy(false);
    if (error)
      return setError(
        "Semak pertindihan syif, nama stok dan kuantiti tersedia.",
      );
    setRevision((n) => n + 1);
    refresh();
  }
  return (
    <div className="space-y-4">
      <h3 className="font-bold">
        Pramusaji · {day} ·{" "}
        {
          shifts.filter((s) =>
            ["accepted", "present", "paid"].includes(s.state),
          ).length
        }{" "}
        disahkan
      </h3>
      {shifts.map((s) => (
        <label className="block" key={s.id}>
          {staff.find((w) => String(w.id) === s.worker)?.full_name || s.worker}
          <select
            disabled={busy}
            className="wm-field"
            value={s.state}
            onChange={(e) =>
              void save(
                supabase
                  .from("wm_shifts")
                  .update({ state: e.target.value })
                  .eq("id", s.id),
              )
            }
          >
            {Object.entries(states).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      ))}
      <form
        className="grid sm:grid-cols-3 gap-3 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void save(
            supabase.from("wm_shifts").insert({
              order_key: id,
              worker: f.get("worker"),
              day,
              allowance: Math.round(Number(f.get("allowance")) * 100),
            }),
          );
        }}
      >
        <label>
          Senarai pendek
          <select required name="worker" className="wm-field">
            {staff.map((w) => (
              <option value={w.id} key={w.id}>
                {w.full_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Elaun (RM)
          <input
            className="wm-field"
            type="number"
            min="0"
            name="allowance"
            required
            step=".01"
          />
        </label>
        <button className="wm-action" disabled={busy || !staff.length}>
          Tambah syif
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <details className="space-y-3">
        <summary>Kalkulator bahan & tempahan stok</summary>
        <div className="grid sm:grid-cols-2 gap-3">
          {(Object.keys(recipe) as (keyof typeof recipe)[]).map((k) => (
            <label key={k}>
              {
                {
                  qty: "Kuantiti seorang",
                  pax: "Tetamu",
                  waste: "Lebihan (%)",
                  pack: "Saiz pek",
                }[k]
              }
              <input
                type="number"
                className="wm-field"
                min="0"
                step="any"
                value={recipe[k]}
                onChange={(e) =>
                  setRecipe({
                    ...recipe,
                    [k]: Math.max(0, Number(e.target.value)),
                  })
                }
              />
            </label>
          ))}
        </div>
        <p>
          {recipe.pack
            ? Math.ceil(
                (recipe.qty * recipe.pax * (1 + recipe.waste / 100)) /
                  recipe.pack,
              ) + " pek diperlukan"
            : "Semak saiz pek"}
        </p>
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void save(
              supabase.from("wm_resources").insert({
                resource: f.get("item"),
                unit: f.get("unit"),
                available: Number(f.get("stock")),
              }),
            );
          }}
        >
          <input
            required
            name="item"
            aria-label="Nama stok"
            className="wm-field"
            placeholder="Nama stok baharu"
          />
          <input
            required
            name="unit"
            className="wm-field"
            aria-label="Unit"
            placeholder="Unit (kg, pek…)"
          />
          <input
            required
            type="number"
            step="any"
            min="0"
            name="stock"
            className="wm-field"
            aria-label="Jumlah stok"
            placeholder="Jumlah stok"
          />
          <button className="wm-action" disabled={busy}>
            Daftar stok
          </button>
        </form>
        <p>Masukkan 0 untuk melepaskan stok selepas majlis.</p>
        {stock.map((r) => (
          <form
            className="flex flex-wrap gap-2 items-end"
            key={r.resource}
            onSubmit={(e) => {
              e.preventDefault();
              void save(
                supabase.rpc("wm_allocate", {
                  k: id,
                  item: r.resource,
                  qty: Number(new FormData(e.currentTarget).get("quantity")),
                }),
              );
            }}
          >
            <label>
              {r.resource} · {r.available} {r.unit} · Ditempah{" "}
              {allocated.find((a) => a.resource === r.resource)?.quantity ?? 0}
              <input
                name="quantity"
                className="wm-field"
                type="number"
                min="0"
                step="any"
                required
              />
            </label>
            <button className="wm-action" disabled={busy}>
              Kemas kini
            </button>
          </form>
        ))}
      </details>
    </div>
  );
}
