import type { DocumentData } from "@/components/DocumentView";
import { documentFilename } from "@/lib/documentFilename";
import { makeDocumentPdf } from "@/lib/documentPdf";

export const runtime = "nodejs";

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
    return new Response(await makeDocumentPdf(doc), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="' + filename + '"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "PDF tidak dapat dijana." }, { status: 400 });
  }
}
