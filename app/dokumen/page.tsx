"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import DocumentView, {
  type DocumentData as Doc,
} from "@/components/DocumentView";
export default function Document() {
  const [doc, set] = useState<Doc | null>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let current = true;
    async function load() {
      const ticket = location.hash.slice(1);
      if (!/^[a-f0-9]{64}$/.test(ticket)) {
        set(null);
        return;
      }
      const { data, error } = await supabase.rpc("wm_guest", { ticket });
      if (current) {
        fail(!!error);
        set(data ?? null);
      }
    }
    void load();
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => {
      current = false;
      window.removeEventListener("hashchange", reload);
    };
  }, []);
  if (!doc)
    return (
      <main className="max-w-md mx-auto py-20 px-6">
        <h1 className="text-2xl font-bold mb-3">Wak Man Catering</h1>
        <p role="status">
          {doc === undefined
            ? "Memuatkan dokumen…"
            : error
              ? "Tidak dapat memuatkan dokumen. Cuba lagi."
              : "Pautan tidak sah atau telah tamat. Minta pautan baharu daripada Wak Man Catering."}
        </p>
      </main>
    );
  return (
    <DocumentView
      doc={doc.kind === "quote" ? { ...doc, event: doc.day, day: null } : doc}
    />
  );
}
