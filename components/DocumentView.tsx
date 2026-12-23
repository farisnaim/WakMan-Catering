"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import s from "./DocumentView.module.css";
import { documentFilename } from "@/lib/documentFilename";

import { Fragment } from "react";
type Line = {
  mode?: string;
  members?: Line[];
  name?: string;
  item_name?: string;
  description?: string | null;
  price?: number;
  unit_price?: number;
  qty?: number;
  quantity?: number;
  total?: number;
  total_price?: number;
  amount?: number;
};
export type Transaction = {
  reference: string;
  time: string;
  method: string;
  sen: number;
};
export type DocumentData = {
  kind: "invoice" | "quote" | "receipt";
  number: string;
  name?: string;
  phone?: string;
  address?: string;
  day?: string | null;
  time?: string;
  venue?: string;
  event?: string | null;
  expiry?: string;
  due?: string | null;
  po?: string | null;
  notes?: string | null;
  status?: string;
  delivery?: number;
  servingType?: string | null;
  paid?: number;
  balance?: number;
  total?: number;
  items?: Line[];
  transactions?: Transaction[];
};
const bank = {
  name: process.env.NEXT_PUBLIC_WM_BANK_NAME,
  account: process.env.NEXT_PUBLIC_WM_BANK_ACCOUNT,
  holder: process.env.NEXT_PUBLIC_WM_BANK_HOLDER,
};
const money = (n: number) =>
  "RM " +
  Number(n).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
function date(v?: string | null, time = false) {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(+d)
    ? v
    : d.toLocaleString("ms-MY", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kuala_Lumpur",
        ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      });
}
export default function DocumentView({
  doc,
  action,
}: {
  doc: DocumentData;
  action?: React.ReactNode;
}) {
  const [copy, setCopy] = useState("Salin No. Akaun");
  const [prepared, setPrepared] = useState<{
    doc: DocumentData;
    file?: File;
    error?: string;
  } | null>(null);
  const pdf = prepared?.doc === doc ? prepared.file : undefined;
  const pdfError = prepared?.doc === doc ? prepared.error : undefined;
  useEffect(() => {
    const controller = new AbortController();
    async function prepare() {
      try {
        const response = await fetch(`/api/documents/${doc.kind}/pdf`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(doc),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("PDF");
        const blob = await response.blob();
        const name = documentFilename(doc.name, doc.number);
        if (!controller.signal.aborted)
          setPrepared({
            doc,
            file: new File([blob], name, { type: "application/pdf" }),
          });
      } catch {
        if (!controller.signal.aborted)
          setPrepared({
            doc,
            error:
              "PDF tidak dapat dijana. Muat semula halaman untuk mencuba lagi.",
          });
      }
    }
    void prepare();
    return () => controller.abort();
  }, [doc]);
  function savePdf() {
    if (!pdf) return;
    const url = URL.createObjectURL(pdf);
    const link = document.createElement("a");
    link.href = url;
    link.download = pdf.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function sharePdf() {
    if (!pdf) return;
    if (navigator.canShare?.({ files: [pdf] })) {
      try {
        await navigator.share({ files: [pdf] });
      } catch (error) {
        if (!(error instanceof Error && error.name === "AbortError")) savePdf();
      }
    } else savePdf();
  }
  const receipt = doc.kind === "receipt",
    quote = doc.kind === "quote",
    invoice = doc.kind === "invoice";
  const rows = doc.transactions ?? [],
    items = doc.items ?? [];
  const title = receipt ? "Resit bayaran" : quote ? "Sebut harga" : "Invois";
  const total = Number(doc.total ?? 0),
    paid = Number(doc.paid ?? 0),
    due = Number(
      doc.balance ?? (Math.round(total * 100) - Math.round(paid * 100)) / 100,
    );
  const cancelled = /^cancell?ed$/i.test(doc.status ?? "");
  const status = receipt
    ? rows.length
      ? "Disahkan"
      : "Tiada transaksi"
    : cancelled
      ? "Dibatalkan"
      : quote
        ? doc.expiry &&
          doc.expiry <
            new Date().toLocaleDateString("sv-SE", {
              timeZone: "Asia/Kuala_Lumpur",
            })
          ? "Tamat tempoh"
          : "Anggaran"
        : due <= 0
          ? "Telah dibayar"
          : paid > 0
            ? "Sebahagian dibayar"
            : "Belum dibayar";
  const badge = (
    <span className={s.badge} data-state={status}>
      {status}
    </span>
  );
  const showBank =
    invoice && !cancelled && !!(bank.name && bank.account && bank.holder);
  const event = doc.event;
  const latest = rows.at(-1);
  const net = rows.reduce((a, r) => a + Number(r.sen), 0) / 100;
  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(bank.account!.replace(/\s/g, ""));
      setCopy("No. akaun disalin");
    } catch {
      setCopy("Sila salin secara manual");
    }
    setTimeout(() => setCopy("Salin No. Akaun"), 2300);
  }
  return (
    <main className={s.page} data-document={doc.kind}>
      <div className={s.wrap}>
        <div className={s.tools}>
          <strong>{doc.number}</strong>
          {badge}
          <div>
            {action}
            {showBank && (
              <button onClick={copyAccount} aria-live="polite">
                {copy}
              </button>
            )}
            <button className={s.print} onClick={savePdf} disabled={!pdf}>
              Simpan PDF
            </button>
            <button className={s.print} onClick={sharePdf} disabled={!pdf}>
              Kongsi PDF
            </button>
            {pdfError && <span role="status">{pdfError}</span>}
          </div>
        </div>
        <article className={s.sheet}>
          <header>
            <Image
              src="/favicon.svg"
              width={80}
              height={80}
              alt="Wak Man Catering"
            />
            <div>
              <h2>WAK MAN CATERING</h2>
              <strong>KAMARUZAMAN ZAINUDDIN</strong>
              <p>
                Perkhidmatan Catering &amp; Tempahan Makanan Secara Korporat
              </p>
              <p>No. SSM 202103208150 (CT0091538-M)</p>
              <p>Faris 019 914 7010 · WakMan 011 5868 1035</p>
            </div>
            <div className={s.title}>
              <h1>{title}</h1>
              <strong>
                {receipt ? "Invois " : ""}
                {doc.number}
              </strong>
              {badge}
            </div>
          </header>
          <section className={s.recipient}>
            <div>
              <small>{receipt ? "Diterima daripada" : title + " kepada"}</small>
              <h3>{doc.name || "Yang DiHormati"}</h3>
              <p>{doc.address}</p>
              <p>{doc.phone}</p>
            </div>
            <dl>
              {!receipt && doc.day && (
                <>
                  <dt>{quote ? "Tarikh dokumen" : "Tarikh invois"}</dt>
                  <dd>{date(doc.day)}</dd>
                </>
              )}
              {receipt && latest && (
                <>
                  <dt>Transaksi terakhir</dt>
                  <dd>{date(latest.time)}</dd>
                </>
              )}
              {doc.po && (
                <>
                  <dt>No. PO</dt>
                  <dd>{doc.po}</dd>
                </>
              )}
              {invoice && doc.due && (
                <>
                  <dt>Bayar sebelum</dt>
                  <dd>{date(doc.due)}</dd>
                </>
              )}
              {quote && doc.expiry && (
                <>
                  <dt>Sah sehingga</dt>
                  <dd>{date(doc.expiry)}</dd>
                </>
              )}
            </dl>
          </section>
          {(event || doc.time || doc.venue || doc.servingType) && (
            <section className={s.event}>
              <h3>Maklumat Majlis &amp; Penghantaran</h3>
              <div>
                {(event || doc.time) && (
                  <div>
                    <small>
                      {doc.time ? "Tarikh & masa majlis" : "Tarikh majlis"}
                    </small>
                    <strong>
                      {[date(event), doc.time].filter(Boolean).join(" · ")}
                    </strong>
                  </div>
                )}
                {doc.servingType && (
                  <div>
                    <small>Majlis | Program</small>
                    <strong>{doc.servingType}</strong>
                  </div>
                )}
                {doc.venue && (
                  <div>
                    <small>Lokasi penghantaran</small>
                    <strong>{doc.venue}</strong>
                  </div>
                )}
              </div>
            </section>
          )}
          <table data-kind={receipt ? "transactions" : "items"}>
            <thead>
              <tr>
                {(receipt
                  ? ["Rujukan transaksi", "Tarikh & masa", "Kaedah", "Jumlah"]
                  : ["Butiran hidangan", "Kuantiti", "Harga seunit", "Jumlah"]
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {receipt
                ? rows.map((r) => (
                    <tr key={r.reference}>
                      <td>
                        <strong>{r.reference}</strong>
                        <p>
                          {Number(r.sen) < 0
                            ? "Bayaran balik"
                            : "Bayaran diterima"}
                        </p>
                      </td>
                      <td>{date(r.time, true)}</td>
                      <td>{r.method}</td>
                      <td>{money(Number(r.sen) / 100)}</td>
                    </tr>
                  ))
                : items.map((i, k) => {
                    const qty = Number(i.qty ?? i.quantity ?? 1),
                      price = i.unit_price ?? i.price,
                      line = i.total_price ?? i.total ?? i.amount;
                    const name =
                      i.item_name ||
                      i.name ||
                      i.description ||
                      "Perkhidmatan katering";
                    if (i.mode && Array.isArray(i.members))
                      return (
                        <Fragment key={k}>
                          <tr className={s.section}>
                            <td>
                              <strong>{name}</strong>
                              <p>
                                {i.mode === "pax"
                                  ? "Harga per pax"
                                  : i.mode === "group"
                                    ? "Harga tetap"
                                    : "Jumlah item"}
                              </p>
                            </td>
                            <td>{i.mode === "pax" ? qty + " pax" : "—"}</td>
                            <td>
                              {i.mode === "pax" ? money(Number(price)) : "—"}
                            </td>
                            <td>{money(Number(line ?? 0))}</td>
                          </tr>
                          {i.members.map((m, j) => (
                            <tr key={j} className={s.member}>
                              <td>{m.item_name}</td>
                              <td>{i.mode === "pax" ? "—" : m.qty}</td>
                              <td>
                                {i.mode === "item"
                                  ? money(Number(m.unit_price))
                                  : "—"}
                              </td>
                              <td>
                                {i.mode === "item"
                                  ? money(Number(m.qty) * Number(m.unit_price))
                                  : "Termasuk"}
                              </td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    return (
                      <tr key={k}>
                        <td>
                          <strong>{name}</strong>
                          {i.description && i.description !== name && (
                            <p>{i.description}</p>
                          )}
                        </td>
                        <td>{qty}</td>
                        <td>{price != null ? money(price) : "—"}</td>
                        <td>
                          {line != null
                            ? money(line)
                            : price != null
                              ? money(qty * price)
                              : "—"}
                        </td>
                      </tr>
                    );
                  })}
              {!receipt && !items.length && (
                <tr>
                  <td colSpan={3}>Perkhidmatan katering</td>
                  <td>
                    {money(
                      (Math.round(total * 100) -
                        Math.round(Number(doc.delivery ?? 0) * 100)) /
                        100,
                    )}
                  </td>
                </tr>
              )}
              {!receipt && (
                <tr>
                  <td colSpan={3}>Caj Penghantaran</td>
                  <td>{money(Number(doc.delivery ?? 0))}</td>
                </tr>
              )}
            </tbody>
          </table>
          <section className={s.summary}>
            {showBank && (
              <div className={s.bank}>
                <h3>Butiran Pembayaran Bank</h3>
                <small>Nama bank</small>
                {bank.name}
                <small>No. akaun</small>
                <strong>{bank.account}</strong>
                <small>Nama pemegang akaun</small>
                {bank.holder}
                <small>Rujukan pembayaran</small>
                {doc.number}
              </div>
            )}
            <div className={s.amounts}>
              {invoice && (
                <>
                  <p>
                    Jumlah keseluruhan <strong>{money(total)}</strong>
                  </p>
                  <p>
                    Telah dibayar <strong>{money(paid)}</strong>
                  </p>
                </>
              )}
              {receipt && (
                <p>
                  Transaksi disahkan <strong>{rows.length}</strong>
                </p>
              )}
              <p>
                {receipt
                  ? "Jumlah bersih"
                  : quote
                    ? "Subtotal termasuk penghantaran"
                    : due < 0
                      ? "Kredit"
                      : cancelled
                        ? "Dibatalkan · Tiada bayaran diperlukan"
                        : "Baki perlu dibayar"}{" "}
                <strong>
                  {money(
                    receipt
                      ? net
                      : quote
                        ? total
                        : cancelled
                          ? 0
                          : Math.abs(due),
                  )}
                </strong>
              </p>
            </div>
          </section>
          {(quote || receipt || doc.notes || (!cancelled && due > 0)) && (
            <section className={s.notes}>
              <h3>
                {quote
                  ? "Nota & Terma Sebut Harga"
                  : receipt
                    ? "Nota Transaksi"
                    : "Nota & Terma Pembayaran"}
              </h3>
              {doc.notes && <p>{doc.notes}</p>}
              {quote && (
                <p>
                  Sebut harga ini adalah anggaran dan tertakluk kepada
                  pengesahan tempahan. Sah antara Wak Man Catering dan pelanggan
                  yang dinamakan sahaja. Sila hubungi kami untuk mengesahkan
                  tempahan.
                </p>
              )}
              {invoice && !cancelled && due > 0 && (
                <p>
                  Sila nyatakan nombor invois sebagai rujukan pindahan bank dan
                  hantarkan bukti pembayaran melalui WhatsApp ke 019-9147010
                  {doc.due ? " sebelum tarikh matang" : ""}.
                </p>
              )}
              {receipt && (
                <p>
                  Resit ini merangkumi transaksi yang disenaraikan sahaja.
                  Bayaran balik ditolak daripada jumlah diterima.
                </p>
              )}
            </section>
          )}
          <footer>
            Terima kasih atas sokongan anda.
            <br />
            Dokumen dijana secara digital · Sah tanpa tandatangan
          </footer>
        </article>
      </div>
    </main>
  );
}
