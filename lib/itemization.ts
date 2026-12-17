import { documentTotals } from "./business.mjs";

export type Mode = "item" | "group" | "pax";
export type Row = {
  item_name: string;
  qty: number | string;
  unit_price: number | string;
};
export type Entry = Row & {
  mode?: Mode;
  members?: Row[];
  pax?: string;
  rate?: string;
  fixed?: string;
};
export const blank = (): Row => ({ item_name: "", qty: 1, unit_price: "" });
export const section = (): Entry => ({
  ...blank(),
  mode: "item",
  members: [blank()],
});

export function parseItems(raw: unknown): Entry[] {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  function read(r: Record<string, unknown>): Row {
    return {
      item_name: String(r.item_name || r.description || r.name || ""),
      qty: Number(r.qty ?? r.quantity ?? 1),
      unit_price: Number(r.unit_price ?? r.price ?? 0),
    };
  }
  return raw.filter(Boolean).map((r) => {
    const row = read(r);
    if (!["item", "group", "pax"].includes(r.mode) || !Array.isArray(r.members))
      return row;
    return {
      ...row,
      mode: r.mode,
      members: r.members.map(read),
      fixed: r.mode === "group" ? String(row.unit_price) : "",
      pax: r.mode === "pax" ? String(row.qty) : "",
      rate: r.mode === "pax" ? String(row.unit_price) : "",
    };
  });
}

export function serializeItems(items: Entry[]) {
  return items.map((e) => {
    const members = e.members?.map((m) => ({
      item_name: m.item_name.trim(),
      qty: e.mode === "pax" ? 1 : Number(m.qty),
      unit_price: e.mode === "item" ? Number(m.unit_price) : 0,
    }));
    const qty =
      e.mode === "pax" ? Number(e.pax || 0) : e.mode ? 1 : Number(e.qty);
    const unit_price =
      e.mode === "item"
        ? documentTotals(members ?? []).itemTotal
        : e.mode === "group"
          ? Number(e.fixed || 0)
          : e.mode === "pax"
            ? Number(e.rate || 0)
            : Number(e.unit_price);
    return {
      item_name: e.item_name.trim(),
      qty,
      quantity: qty,
      unit_price,
      total_price: documentTotals([{ qty, unit_price }]).itemTotal,
      ...(e.mode ? { mode: e.mode, members } : {}),
    };
  });
}
export function itemError(items: Entry[]) {
  const count = (n: unknown) =>
    Number.isSafeInteger(Number(n)) && Number(n) > 0;
  const price = (n: unknown) =>
    /^\d+(\.\d{1,2})?$/.test(String(n)) &&
    Number.isSafeInteger(Math.round(Number(n) * 100));
  if (!items.length) return "Tambah sekurang-kurangnya satu item atau seksyen.";
  for (const e of items) {
    if (!e.item_name.trim())
      return e.mode ? "Masukkan nama seksyen." : "Masukkan nama item.";
    if (e.mode === "item" && !e.members?.length)
      return "Tambah item dalam seksyen ini.";
    if (e.mode === "pax" && (!count(e.pax) || !price(e.rate)))
      return "Semak bilangan pax dan harga per pax.";
    if (e.mode === "group" && !price(e.fixed))
      return "Masukkan harga seksyen yang sah.";
    for (const m of e.members ?? [e]) {
      if (!m.item_name.trim())
        return "Lengkapkan nama item atau padam baris kosong.";
      if (e.mode !== "pax" && !count(m.qty))
        return "Kuantiti mesti nombor bulat sekurang-kurangnya 1.";
      if ((!e.mode || e.mode === "item") && !price(m.unit_price))
        return "Masukkan harga unit. Gunakan 0 jika percuma.";
    }
  }
  if (
    !Number.isSafeInteger(
      Math.round(documentTotals(serializeItems(items)).itemTotal * 100),
    )
  )
    return "Jumlah terlalu besar.";
  return "";
}
