"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
export type Extra = {
  id: string;
  name: string;
  sen: number;
  unit: "fixed" | "guest" | "item";
};
export default function Extras({
  id,
  initial,
}: {
  id: number;
  initial: Extra[];
}) {
  const [rows, setRows] = useState(initial),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(next: Extra[]) {
    setBusy(true);
    const { error } = await supabase
      .from("menu_packages")
      .update({ wm_extras: next })
      .eq("id", id)
      .select("id")
      .single();
    setBusy(false);
    if (error) return setNotice("Gagal menyimpan tambahan.");
    setRows(next);
    setNotice("Disimpan.");
  }
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer">Tambahan ({rows.length})</summary>
      {rows.map((r) => (
        <p key={r.id}>
          {r.name} · {rm(r.sen)}{" "}
          <button
            className="underline"
            disabled={busy}
            type="button"
            onClick={() => void save(rows.filter((a) => a.id !== r.id))}
          >
            Keluarkan
          </button>
        </p>
      ))}
      <form
        className="mt-3 space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form);
          await save([
            ...rows,
            {
              id: crypto.randomUUID(),
              name: String(f.get("name")).trim(),
              sen: Math.round(Number(f.get("price")) * 100),
              unit: f.get("unit") as Extra["unit"],
            },
          ]);
        }}
      >
        <label>
          Nama
          <input className="wm-field" required maxLength={70} name="name" />
        </label>
        <label>
          Harga (RM)
          <input
            className="wm-field"
            type="number"
            min=".01"
            step=".01"
            max="100000"
            name="price"
            required
          />
        </label>
        <select className="wm-field" name="unit" aria-label="Jenis caj">
          <option value="fixed">Sekali</option>
          <option value="guest">Setiap tetamu</option>
          <option value="item">Setiap unit</option>
        </select>
        <button disabled={busy} className="wm-action">
          Tambah pilihan
        </button>
        <p role="status">{notice}</p>
      </form>
    </details>
  );
}
