import type { DocumentData } from "@/components/DocumentView";
import { documentFilename } from "@/lib/documentFilename";

export const runtime = "nodejs";

function ascii(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\x7e]/g, " ");
}

function escapePdf(value: string) {
  return value.replace(/([\\()])/g, "\\$1");
}

function makePdf(doc: DocumentData): Uint8Array<ArrayBuffer> {
  const pages: string[] = [];
  let commands = "";
  let y = 790;
  function line(value: unknown, size = 11, bold = false) {
    const words = ascii(value).split(/\s+/).filter(Boolean);
    const max = Math.floor(490 / (size * 0.55));
    let row = "";
    const draw = (text: string) => {
      if (y < 55) {
        pages.push(commands);
        commands = "";
        y = 790;
      }
      commands += `BT /${bold ? "F2" : "F1"} ${size} Tf 48 ${y} Td (${escapePdf(text)}) Tj ET\n`;
      y -= size + 5;
    };
    for (let word of words) {
      while (word.length > max) {
        if (row) {
          draw(row);
          row = "";
        }
        draw(word.slice(0, max));
        word = word.slice(max);
      }
      if (row && row.length + word.length + 1 > max) {
        draw(row);
        row = "";
      }
      row += (row ? " " : "") + word;
    }
    draw(row);
  }
  const money = (n: unknown) => "RM " + Number(n ?? 0).toFixed(2);
  line("WAK MAN CATERING", 18, true);
  line("KAMARUZAMAN ZAINUDDIN");
  line("No. SSM 202103208150 (CT0091538-M)");
  line("Admin 019 914 7010 | WakMan 019 645 6542");
  line("");
  line(
    (doc.kind === "quote"
      ? "Sebut harga"
      : doc.kind === "receipt"
        ? "Resit bayaran"
        : "Invois") +
      " " +
      doc.number,
    16,
    true,
  );
  for (const value of [
    doc.name,
    doc.address,
    doc.phone,
    doc.status,
    doc.day,
    doc.event,
    doc.time,
    doc.venue,
    doc.servingType,
    doc.po,
    doc.due,
    doc.expiry,
  ]) {
    if (value) line(value);
  }
  line("");
  if (doc.kind === "receipt") {
    line("Transaksi", 12, true);
    for (const row of doc.transactions ?? []) {
      line(
        `${row.reference} | ${row.time} | ${row.method} | ${money(row.sen / 100)}`,
      );
    }
    line(
      "Jumlah bersih: " +
        money(
          (doc.transactions ?? []).reduce(
            (sum, row) => sum + Number(row.sen),
            0,
          ) / 100,
        ),
      12,
      true,
    );
  } else {
    line("Butiran hidangan", 12, true);
    for (const item of doc.items ?? []) {
      const qty = item.qty ?? item.quantity ?? 1;
      const price = item.unit_price ?? item.price;
      const total =
        item.total_price ?? item.total ?? item.amount ?? (price ?? 0) * qty;
      line(
        `${item.item_name || item.name || item.description || "Perkhidmatan katering"} | ${qty} | ${price == null ? "-" : money(price)} | ${money(total)}`,
      );
      for (const member of item.members ?? []) {
        line(
          `  ${member.item_name ?? member.name ?? ""} | ${member.qty ?? member.quantity ?? ""}`,
        );
      }
    }
    if (!doc.items?.length) line("Perkhidmatan katering");
    line("Caj penghantaran: " + money(doc.delivery));
    line("Jumlah: " + money(doc.total), 13, true);
    if (doc.kind === "invoice") {
      line("Telah dibayar: " + money(doc.paid));
      line(
        "Baki: " +
          money(doc.balance ?? Number(doc.total ?? 0) - Number(doc.paid ?? 0)),
      );
    }
  }
  if (doc.notes) {
    line("");
    line("Nota", 12, true);
    line(doc.notes);
  }
  line("");
  line("Terima kasih atas sokongan anda.");
  line("Dokumen dijana secara digital");
  pages.push(commands);

  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  for (let i = 0; i < pages.length; i++) {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
    );
    objects.push(
      `<< /Length ${pages[i].length} >>\nstream\n${pages[i]}endstream`,
    );
  }
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1))
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

export async function POST(request: Request) {
  try {
    const doc = (await request.json()) as DocumentData;
    if (
      !doc ||
      !["invoice", "quote", "receipt"].includes(doc.kind) ||
      typeof doc.number !== "string" ||
      (doc.items != null && !Array.isArray(doc.items)) ||
      (doc.transactions != null && !Array.isArray(doc.transactions))
    ) {
      return Response.json({ error: "Dokumen tidak sah." }, { status: 400 });
    }
    const filename = documentFilename(doc.name, doc.number);
    return new Response(makePdf(doc), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "PDF tidak dapat dijana." }, { status: 400 });
  }
}
