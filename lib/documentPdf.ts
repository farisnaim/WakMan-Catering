import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { DocumentData } from "@/components/DocumentView";

const ink = "0.06 0.09 0.16";
const muted = "0.32 0.38 0.47";
const border = "0.87 0.90 0.94";
const pale = "0.97 0.98 0.99";
const blue = "0.15 0.39 0.92";

function ascii(value: unknown) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7e]/g, " ");
}

function escape(value: string) {
  return value.replace(/([\\()])/g, "\\$1");
}

// Approximate Helvetica widths for wrapping and right alignment.
function width(value: string, size: number) {
  return [...value].reduce(
    (sum, char) =>
      sum +
      (" ilI.,:;!|'".includes(char)
        ? 0.27
        : "MW@%".includes(char)
          ? 0.88
          : /[A-Z]/.test(char)
            ? 0.66
            : 0.53) *
        size,
    0,
  );
}

function wrap(value: unknown, size: number, max: number) {
  const lines: string[] = [];
  let line = "";
  for (let word of ascii(value).split(/\s+/).filter(Boolean)) {
    while (width(word, size) > max) {
      if (line) {
        lines.push(line);
        line = "";
      }
      let n = 1;
      while (n < word.length && width(word.slice(0, n + 1), size) <= max) n++;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    if (line && width(line + " " + word, size) > max) {
      lines.push(line);
      line = "";
    }
    if (word) line += (line ? " " : "") + word;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

async function logoHex() {
  const svg = await readFile(path.join(process.cwd(), "public", "favicon.svg"));
  const pixels = await sharp(svg)
    .resize(160, 124, { fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .removeAlpha()
    .raw()
    .toBuffer();
  return pixels.toString("hex") + ">";
}

export async function makeDocumentPdf(
  doc: DocumentData,
): Promise<Uint8Array<ArrayBuffer>> {
  const image = await logoHex();
  const pages: string[] = [];
  let commands = "";
  let y = 38;
  const accent =
    doc.kind === "quote"
      ? "0.89 0.56 0.07"
      : doc.kind === "receipt"
        ? ink
        : blue;
  const title =
    doc.kind === "quote"
      ? "SEBUT HARGA"
      : doc.kind === "receipt"
        ? "RESIT BAYARAN"
        : "INVOIS";
  const money = (n: unknown) =>
    "RM " +
    Number(n ?? 0).toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  function date(value?: string | null) {
    if (!value) return "";
    const parsed = new Date(value);
    return Number.isNaN(+parsed)
      ? value
      : parsed.toLocaleDateString("ms-MY", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kuala_Lumpur",
        });
  }
  function text(
    value: unknown,
    x: number,
    top: number,
    size = 10,
    bold = false,
    color = ink,
    right = false,
  ) {
    const str = ascii(value);
    if (right) x -= width(str, size);
    commands +=
      "BT /" +
      (bold ? "F2" : "F1") +
      " " +
      size +
      " Tf " +
      color +
      " rg 1 0 0 1 " +
      x.toFixed(2) +
      " " +
      (842 - top - size).toFixed(2) +
      " Tm (" +
      escape(str) +
      ") Tj ET\n";
  }
  function box(
    x: number,
    top: number,
    w: number,
    h: number,
    fill: string,
    stroke?: string,
    radius = 0,
    topOnly = false,
  ) {
    const bottom = 842 - top - h;
    const upper = bottom + h;
    const r = Math.min(radius, w / 2, h / 2);
    commands += fill + " rg " + (stroke ? stroke + " RG 0.7 w " : "");
    if (!r) {
      commands += [x, bottom, w, h].join(" ") + " re ";
    } else {
      const b = topOnly ? 0 : r;
      const k = 0.5522847498;
      const point = (a: number, c: number) => a.toFixed(2) + " " + c.toFixed(2);
      commands +=
        point(x + b, bottom) +
        " m " +
        point(x + w - b, bottom) +
        " l " +
        point(x + w - b + k * b, bottom) +
        " " +
        point(x + w, bottom + b - k * b) +
        " " +
        point(x + w, bottom + b) +
        " c " +
        point(x + w, upper - r) +
        " l " +
        point(x + w, upper - r + k * r) +
        " " +
        point(x + w - r + k * r, upper) +
        " " +
        point(x + w - r, upper) +
        " c " +
        point(x + r, upper) +
        " l " +
        point(x + r - k * r, upper) +
        " " +
        point(x, upper - r + k * r) +
        " " +
        point(x, upper - r) +
        " c " +
        point(x, bottom + b) +
        " l " +
        point(x, bottom + b - k * b) +
        " " +
        point(x + b - k * b, bottom) +
        " " +
        point(x + b, bottom) +
        " c h ";
    }
    commands += (stroke ? "B" : "f") + "\n";
  }
  function rule(top: number, color = border) {
    box(38, top, 519, 1, color);
  }
  function wrapped(
    value: unknown,
    x: number,
    top: number,
    max: number,
    size = 10,
    bold = false,
    color = ink,
  ) {
    const lines = wrap(value, size, max);
    lines.forEach((part, i) =>
      text(part, x, top + i * (size + 4), size, bold, color),
    );
    return lines.length * (size + 4);
  }
  function nextPage() {
    pages.push(commands);
    commands = "";
    y = 38;
    text("WAK MAN CATERING", 38, y, 13, true);
    text(title + "  " + doc.number, 557, y, 10, true, accent, true);
    rule(y + 23, accent);
    y += 37;
  }
  function space(height: number) {
    if (y + height > 790) nextPage();
  }
  commands += "q 62 0 0 48 38 753 cm /Logo Do Q\n";
  text("WAK MAN CATERING", 112, 38, 15, true);
  text("KAMARUZAMAN ZAINUDDIN", 112, 58, 9, true, muted);
  text("No. SSM 202103208150 (CT0091538-M)", 112, 72, 8, false, muted);
  text("Faris 019 914 7010 | WakMan 011 5868 1035", 112, 84, 8, false, muted);
  text(title, 557, 38, 17, true, accent, true);
  wrap(doc.number, 8, 125).forEach((part, i) =>
    text(part, 557, 60 + i * 11, 8, true, muted, true),
  );
  const cancelled = /^cancell?ed$/i.test(doc.status ?? "");
  const status =
    doc.kind === "receipt"
      ? "Disahkan"
      : cancelled
        ? "Dibatalkan"
        : doc.kind === "quote"
          ? "Anggaran"
          : Number(
                doc.balance ?? Number(doc.total ?? 0) - Number(doc.paid ?? 0),
              ) <= 0
            ? "Telah dibayar"
            : Number(doc.paid ?? 0) > 0
              ? "Sebahagian dibayar"
              : "Belum dibayar";
  text(status, 557, 86, 8, true, muted, true);
  rule(102, accent);
  y = 116;

  const recipient = [doc.name || "Pelanggan", doc.address, doc.phone].filter(
    Boolean,
  );
  const dates = [
    ["Tarikh dokumen", date(doc.day)],
    ["Bayar sebelum", date(doc.due)],
    ["Sah sehingga", date(doc.expiry)],
    ["No. PO", doc.po],
  ].filter((entry) => entry[1]);
  const leftHeight = recipient.reduce(
    (sum, v, i) =>
      sum + wrap(v, i === 0 ? 12 : 10, 240).length * (i === 0 ? 16 : 14),
    0,
  );
  const rightHeight = dates.reduce(
    (sum, entry) => sum + wrap(entry[0] + ": " + entry[1], 9, 220).length * 13,
    0,
  );
  const cardHeight = 30 + Math.max(leftHeight, rightHeight);
  box(38, y, 519, cardHeight, pale, border, 10);
  text(
    doc.kind === "receipt" ? "DITERIMA DARIPADA" : "PELANGGAN",
    50,
    y + 8,
    8,
    true,
    muted,
  );
  let left = y + 23;
  recipient.forEach((v, i) => {
    left += wrapped(
      v,
      50,
      left,
      240,
      i === 0 ? 12 : 10,
      i === 0,
      i === 0 ? ink : muted,
    );
  });
  let right = y + 23;
  dates.forEach((entry) => {
    right += wrapped(
      entry[0] + ": " + entry[1],
      310,
      right,
      232,
      9,
      false,
      muted,
    );
  });
  y += cardHeight + 12;

  const event = [
    ["Tarikh majlis", date(doc.event)],
    ["Masa", doc.time],
    ["Majlis | Program", doc.servingType],
    ["Lokasi penghantaran", doc.venue],
  ].filter((entry) => entry[1]);
  if (event.length) {
    const h =
      30 +
      event.reduce(
        (sum, entry) =>
          sum + wrap(entry[0] + ": " + entry[1], 10, 490).length * 14,
        0,
      );
    space(h);
    box(38, y, 519, h, "0.96 0.98 1", "0.80 0.87 0.98", 10);
    text("Maklumat Majlis & Penghantaran", 50, y + 8, 11, true, blue);
    let rowY = y + 24;
    event.forEach((entry) => {
      rowY += wrapped(entry[0] + ": " + entry[1], 50, rowY, 490);
    });
    y += h + 14;
  }
  const receipt = doc.kind === "receipt";
  function tableHeader() {
    box(38, y, 519, 24, ink, undefined, 6, true);
    text(
      receipt ? "Rujukan transaksi" : "Butiran hidangan",
      48,
      y + 6,
      9,
      true,
      "1 1 1",
    );
    text(receipt ? "Tarikh" : "Kuantiti", 349, y + 6, 9, true, "1 1 1", true);
    text(
      receipt ? "Kaedah" : "Harga seunit",
      445,
      y + 6,
      9,
      true,
      "1 1 1",
      true,
    );
    text("Jumlah", 547, y + 6, 9, true, "1 1 1", true);
    y += 24;
  }
  space(50);
  tableHeader();
  function tableRow(
    label: unknown,
    a: unknown,
    b: unknown,
    total: unknown,
    group = false,
    indent = false,
  ) {
    const lines = wrap(label, 9, indent ? 193 : 210);
    const h = Math.max(23, lines.length * 13 + 10);
    if (y + h > 790) {
      nextPage();
      tableHeader();
    }
    if (group) box(38, y, 519, h, pale);
    lines.forEach((part, i) =>
      text(
        part,
        indent ? 59 : 48,
        y + 5 + i * 13,
        9,
        group,
        indent ? muted : ink,
      ),
    );
    text(a, 349, y + 5, 9, false, muted, true);
    text(b, 445, y + 5, 9, false, muted, true);
    text(total, 547, y + 5, 9, true, ink, true);
    y += h;
    rule(y - 1);
  }
  if (receipt) {
    for (const row of doc.transactions ?? [])
      tableRow(
        row.reference,
        row.time?.slice(0, 10),
        row.method,
        money(row.sen / 100),
      );
  } else {
    for (const item of doc.items ?? []) {
      const qty = item.qty ?? item.quantity ?? 1;
      const price = item.unit_price ?? item.price;
      const total =
        item.total_price ?? item.total ?? item.amount ?? (price ?? 0) * qty;
      tableRow(
        item.item_name ||
          item.name ||
          item.description ||
          "Perkhidmatan katering",
        item.mode && item.mode !== "pax" ? "-" : qty,
        price == null ? "-" : money(price),
        money(total),
        !!item.mode,
      );
      for (const member of item.members ?? []) {
        tableRow(
          member.item_name ?? member.name ?? "",
          member.qty ?? member.quantity ?? "-",
          "-",
          "-",
          false,
          true,
        );
      }
    }
    tableRow("Caj Penghantaran", "-", "-", money(doc.delivery));
  }
  y += 16;
  const totals = receipt
    ? [
        [
          "Jumlah bersih",
          money(
            (doc.transactions ?? []).reduce(
              (sum, r) => sum + Number(r.sen),
              0,
            ) / 100,
          ),
        ],
      ]
    : doc.kind === "quote"
      ? [["Subtotal termasuk penghantaran", money(doc.total)]]
      : [
          ["Jumlah keseluruhan", money(doc.total)],
          ["Telah dibayar", money(doc.paid)],
          [
            "Baki perlu dibayar",
            money(
              doc.balance ?? Number(doc.total ?? 0) - Number(doc.paid ?? 0),
            ),
          ],
        ];
  const bank = [
    process.env.NEXT_PUBLIC_WM_BANK_NAME,
    process.env.NEXT_PUBLIC_WM_BANK_ACCOUNT,
    process.env.NEXT_PUBLIC_WM_BANK_HOLDER,
  ];
  const showBank = doc.kind === "invoice" && !cancelled && bank.every(Boolean);
  const bankLines = showBank
    ? [
        "Nama bank: " + bank[0],
        "No. akaun: " + bank[1],
        "Pemegang: " + bank[2],
        "Rujukan: " + doc.number,
      ]
    : [];
  const bankHeight = showBank
    ? 28 +
      bankLines.reduce((sum, line) => sum + wrap(line, 9, 215).length * 13, 0)
    : 0;
  const summaryHeight = Math.max(totals.length * 24 + 10, bankHeight);
  space(summaryHeight + 14);
  if (showBank) {
    box(38, y, 230, bankHeight, pale, border, 10);
    text("Butiran Pembayaran Bank", 48, y + 7, 10, true, blue);
    let bankY = y + 23;
    for (const line of bankLines)
      bankY += wrapped(line, 48, bankY, 215, 9, false, muted);
  }
  box(280, y, 277, totals.length * 24 + 10, pale, border, 10);
  totals.forEach(([label, amount], i) => {
    const last = i === totals.length - 1;
    text(label, 290, y + 6 + i * 24, 9, last);
    text(
      amount,
      547,
      y + 6 + i * 24,
      last ? 11 : 9,
      true,
      last ? accent : ink,
      true,
    );
  });
  y += summaryHeight + 12;
  const notes = [
    doc.notes,
    doc.kind === "quote"
      ? "Sebut harga ini adalah anggaran dan tertakluk kepada pengesahan tempahan."
      : "",
    receipt ? "Resit ini merangkumi transaksi yang disenaraikan sahaja." : "",
  ].filter(Boolean);
  if (notes.length) {
    space(30);
    text("Nota & Terma", 38, y, 11, true);
    y += 18;
    for (const note of notes) {
      for (const part of wrap(note, 9, 519)) {
        space(14);
        text(part, 38, y, 9, false, muted);
        y += 14;
      }
    }
  }
  space(34);
  rule(y + 4);
  text("Terima kasih atas sokongan anda.", 390, y + 11, 9, false, muted, true);
  text("Dokumen dijana secara digital", 390, y + 23, 8, false, muted, true);
  pages.push(commands);

  const imageId = 5 + pages.length * 2;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" +
      pages.map((_, i) => 5 + i * 2 + " 0 R").join(" ") +
      "] /Count " +
      pages.length +
      " >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  pages.forEach((stream, i) => {
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo " +
        imageId +
        " 0 R >> >> /Contents " +
        (6 + i * 2) +
        " 0 R >>",
    );
    objects.push(
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream",
    );
  });
  objects.push(
    "<< /Type /XObject /Subtype /Image /Width 160 /Height 124 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /ASCIIHexDecode /Length " +
      image.length +
      " >>\nstream\n" +
      image +
      "\nendstream",
  );
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + " 0 obj\n" + obj + "\nendobj\n";
  });
  const xref = pdf.length;
  pdf += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n";
  for (const offset of offsets.slice(1))
    pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf +=
    "trailer\n<< /Size " +
    offsets.length +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n";
  return new TextEncoder().encode(pdf);
}
