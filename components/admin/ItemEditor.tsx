import {
  blank,
  section,
  serializeItems,
  type Entry,
  type Row,
  type Mode,
} from "@/lib/itemization";
import { documentTotals } from "@/lib/business.mjs";
import { useRef } from "react";

const field =
  "block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500";
const add =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50";
const rm = (v: number) =>
  "RM " +
  v.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function ItemEditor({
  items,
  onChange,
}: {
  items: Entry[];
  onChange: (v: Entry[]) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const focus = (selector: string) =>
    requestAnimationFrame(() => {
      const fields = root.current?.querySelectorAll<HTMLInputElement>(selector);
      if (fields?.length) fields[fields.length - 1].focus();
    });
  function append(group: boolean) {
    const last = items.at(-1);
    const replace =
      group &&
      last &&
      !last.mode &&
      !last.item_name.trim() &&
      !Number(last.unit_price) &&
      Number(last.qty) === 1;
    onChange([
      ...(replace ? items.slice(0, -1) : items),
      group ? section() : blank(),
    ]);
    focus(group ? '[aria-label="Nama seksyen"]' : '[aria-label="Nama item"]');
  }
  function remove(i: number) {
    if (items[i].mode && !confirm("Padam seksyen dan semua item di dalamnya?"))
      return;
    onChange(items.length === 1 ? [blank()] : items.filter((_, j) => j !== i));
  }
  function row(
    m: Row,
    key: number,
    update: (v: Partial<Row>) => void,
    del: () => void,
    mode?: Mode,
  ) {
    const bundled = mode === "group" || mode === "pax";
    return (
      <div
        key={key}
        className="grid grid-cols-12 gap-2 items-end rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600 font-semibold"
      >
        <label className="col-span-10 xl:col-span-4">
          Nama item
          <input
            aria-label="Nama item"
            className={field}
            placeholder="Cth. Nasi minyak"
            value={m.item_name}
            onChange={(ev) => update({ item_name: ev.target.value })}
          />
        </label>
        <button
          type="button"
          aria-label="Padam item"
          title="Padam item"
          className="col-span-2 xl:col-span-1 xl:order-last text-rose-700 rounded-lg py-2 hover:bg-rose-50 text-base"
          onClick={del}
        >
          ✕
        </button>
        {mode !== "pax" && (
          <label className="col-span-4 xl:col-span-2">
            Kuantiti
            <input
              aria-label="Kuantiti"
              className={field}
              type="number"
              min="1"
              step="1"
              value={m.qty}
              onChange={(ev) => update({ qty: ev.target.value })}
            />
          </label>
        )}
        {!bundled && (
          <label className="col-span-4 xl:col-span-2">
            Unit (RM)
            <input
              aria-label="Harga unit RM"
              placeholder="0.00"
              type="number"
              min="0"
              step=".01"
              className={field}
              value={m.unit_price}
              onChange={(ev) => update({ unit_price: ev.target.value })}
            />
          </label>
        )}
        <span className="col-span-4 xl:col-span-3 py-2 text-right text-slate-900 break-words tabular-nums">
          {bundled ? "Termasuk" : rm(documentTotals([m]).itemTotal)}
        </span>
      </div>
    );
  }
  return (
    <div ref={root} className="space-y-3 min-w-0">
      <h2 className="font-bold text-slate-900">Senarai item</h2>
      {items.map((e, i) => {
        const patch = (v: Partial<Entry>) =>
          onChange(items.map((a, j) => (i === j ? { ...a, ...v } : a)));
        if (!e.mode) return row(e, i, patch, () => remove(i));
        const members = e.members ?? [];
        return (
          <section
            key={i}
            data-section={i}
            className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
          >
            <div className="bg-slate-900 p-4 text-white space-y-3 text-xs font-semibold">
              <div className="flex justify-between items-center">
                <span className="uppercase tracking-widest text-amber-300">
                  Seksyen {items.slice(0, i + 1).filter((x) => x.mode).length}
                </span>
                <button
                  type="button"
                  className="text-white underline underline-offset-4"
                  onClick={() => remove(i)}
                >
                  Padam seksyen
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label>
                  Nama seksyen
                  <input
                    aria-label="Nama seksyen"
                    placeholder="Cth. Hidangan utama"
                    className={field}
                    value={e.item_name}
                    onChange={(ev) => patch({ item_name: ev.target.value })}
                  />
                </label>
                <label>
                  Kaedah harga
                  <select
                    aria-label="Kaedah harga"
                    className={field}
                    value={e.mode}
                    onChange={(ev) => patch({ mode: ev.target.value as Mode })}
                  >
                    <option value="item">Harga item</option>
                    <option value="group">Harga seksyen</option>
                    <option value="pax">Harga per pax</option>
                  </select>
                </label>
                {e.mode === "group" && (
                  <label>
                    Harga seksyen (RM)
                    <input
                      className={field}
                      type="number"
                      min="0"
                      step=".01"
                      value={e.fixed ?? ""}
                      onChange={(ev) => patch({ fixed: ev.target.value })}
                    />
                  </label>
                )}
                {e.mode === "pax" && (
                  <>
                    <label>
                      Bilangan pax
                      <input
                        className={field}
                        type="number"
                        min="1"
                        step="1"
                        value={e.pax ?? ""}
                        onChange={(ev) => patch({ pax: ev.target.value })}
                      />
                    </label>
                    <label>
                      Harga per pax (RM)
                      <input
                        className={field}
                        type="number"
                        min="0"
                        step=".01"
                        value={e.rate ?? ""}
                        onChange={(ev) => patch({ rate: ev.target.value })}
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
            <div className="p-3 space-y-2">
              {members.map((m, k) =>
                row(
                  m,
                  k,
                  (v) =>
                    patch({
                      members: members.map((a, j) =>
                        j === k ? { ...a, ...v } : a,
                      ),
                    }),
                  () => patch({ members: members.filter((_, j) => j !== k) }),
                  e.mode,
                ),
              )}
              <button
                type="button"
                className={add}
                onClick={() => {
                  patch({ members: [...members, blank()] });
                  focus('[data-section="' + i + '"] [aria-label="Nama item"]');
                }}
              >
                + Item dalam seksyen
              </button>
              <div className="flex flex-wrap justify-between gap-2 pt-2 text-xs text-slate-600">
                <span>
                  {e.mode === "pax"
                    ? (e.pax || 0) + " pax × " + rm(Number(e.rate || 0))
                    : e.mode === "group"
                      ? "Harga tetap termasuk semua item"
                      : "Jumlah harga item"}
                </span>
                <strong className="text-slate-900" aria-live="polite">
                  Subtotal {rm(serializeItems([e])[0].total_price)}
                </strong>
              </div>
            </div>
          </section>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={add} onClick={() => append(false)}>
          + Tambah item
        </button>
        <button
          type="button"
          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-amber-300"
          onClick={() => append(true)}
        >
          + Tambah seksyen
        </button>
      </div>
    </div>
  );
}
