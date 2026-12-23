"use client";
import type { Extra } from "./admin/Extras";
import { useState } from "react";
import { estimate, phoneMY, rm, todayMY } from "@/lib/business.mjs";
import { supabase } from "@/lib/supabase";
export default function Estimate({
  pkg,
}: {
  pkg: {
    wm_extras?: Extra[];
    id: number;
    name: string;
    minimum_pax: number;
    price_per_pax: number;
  };
}) {
  const [qty, setQty] = useState(String(pkg.minimum_pax)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ref, setRef] = useState(""),
    [key, setKey] = useState(""),
    [message, setMessage] = useState("");
  const [options, setOptions] = useState<Record<string, number>>({});
  const base = estimate(pkg.price_per_pax, Number(qty), pkg.minimum_pax);
  const extras = pkg.wm_extras ?? [];
  const chosen = extras
    .filter((a) => options[a.id] > 0)
    .map((a) => ({
      ...a,
      count: a.unit === "guest" ? Number(qty) : options[a.id],
    }));
  const amount = base
    ? base + chosen.reduce((total, a) => total + a.sen * a.count, 0)
    : null;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !amount) return;
    const form = new FormData(e.currentTarget),
      get = (k: string) => String(form.get(k) || "").trim();
    const phone = phoneMY(get("phone"));
    if (!phone) return setError("Semak nombor telefon bimbit anda.");
    const id = key || crypto.randomUUID();
    setKey(id);
    setBusy(true);
    setError("");
    const summary = [
      pkg.name,
      qty + " pax",
      get("date"),
      get("time"),
      get("location"),
      ...chosen.map((a) => a.name + " × " + a.count),
      get("details"),
      rm(amount),
    ]
      .filter(Boolean)
      .join(" · ");
    setMessage(summary);
    try {
      const { error } = await supabase.rpc("wm_enquire", {
        ref: id,
        package_key: String(pkg.id),
        guests: Number(qty),
        expected: amount,
        choices: Object.fromEntries(chosen.map((a) => [a.id, options[a.id]])),
        contact: get("name"),
        mobile: phone,
        day: get("date"),
        slot: get("time"),
        venue: get("location"),
        notes: get("details"),
      });
      if (error) {
        setError(
          error.message.includes("price_changed")
            ? "Harga atau ketersediaan berubah. Muat semula untuk semak anggaran."
            : "Pertanyaan belum disahkan. Cuba lagi atau gunakan WhatsApp di bawah.",
        );
        return;
      }
      setRef(id);
    } finally {
      setBusy(false);
    }
  }
  if (ref)
    return (
      <div role="status" className="p-4 rounded-xl bg-emerald-950 break-words">
        Pertanyaan diterima. Tarikh belum disahkan.
        <p className="font-mono my-2">{ref}</p>
        <a
          className="underline"
          href={
            "https://wa.me/601158681035?text=" +
            encodeURIComponent(message + " · Rujukan " + ref)
          }
        >
          Susul melalui WhatsApp
        </a>
      </div>
    );
  return (
    <form
      onSubmit={submit}
      className="rounded-2xl bg-slate-950 p-4 space-y-3 text-sm"
    >
      <label className="block">
        Bilangan tetamu
        <input
          className="wm-field mt-1"
          type="number"
          required
          min={pkg.minimum_pax}
          max="100000"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
      </label>
      {extras.map((a) => (
        <label className="block" key={a.id}>
          {a.unit === "item" ? (
            <input
              type="number"
              className="wm-field"
              min="0"
              max="10000"
              value={options[a.id] ?? 0}
              onChange={(e) =>
                setOptions({ ...options, [a.id]: Number(e.target.value) })
              }
            />
          ) : (
            <input
              type="checkbox"
              checked={!!options[a.id]}
              onChange={(e) =>
                setOptions({ ...options, [a.id]: Number(e.target.checked) })
              }
            />
          )}{" "}
          {a.name} · {rm(a.sen)}{" "}
          {a.unit === "guest"
            ? "/ pax"
            : a.unit === "item"
              ? "/ unit"
              : "sekali"}
        </label>
      ))}
      <p aria-live="polite" className="font-bold text-amber-400 text-lg">
        {amount
          ? "Anggaran " + rm(amount)
          : "Masukkan " + pkg.minimum_pax + " hingga 100,000 tetamu"}
      </p>
      <p className="text-slate-300">
        Termasuk pilihan di atas. Penghantaran dan pilihan bertanda * perlu
        disahkan.
      </p>
      <details>
        <summary className="cursor-pointer font-bold text-amber-300 py-3">
          Minta sebut harga
        </summary>
        <fieldset disabled={busy} className="space-y-3 min-w-0">
          {[
            ["date", "Tarikh majlis", "date"],
            ["time", "Masa hidangan", "time"],
            ["location", "Kawasan majlis", "text"],
            ["name", "Nama", "text"],
            ["phone", "Telefon bimbit", "tel"],
          ].map(([name, label, type]) => (
            <label className="block" key={name}>
              {label}
              <input
                className="wm-field"
                type={type}
                name={name}
                required
                maxLength={120}
                min={name === "date" ? todayMY() : undefined}
              />
            </label>
          ))}
          <label className="block">
            Jenis majlis, tambahan atau diet (pilihan)
            <textarea className="wm-field" name="details" maxLength={500} />
          </label>
          <p>
            Kami akan menghubungi anda untuk mengesahkan harga dan kekosongan.
            Ini belum menempah tarikh.
          </p>
          <button className="wm-action w-full" disabled={!amount || busy}>
            {busy ? "Menghantar…" : "Hantar pertanyaan"}
          </button>
          {error && (
            <p role="alert">
              {error}{" "}
              <a
                className="underline"
                href={
                  "https://wa.me/601158681035?text=" +
                  encodeURIComponent(message)
                }
              >
                Hantar butiran di WhatsApp
              </a>
            </p>
          )}
        </fieldset>
      </details>
    </form>
  );
}
