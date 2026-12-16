"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
type Shift = {
  shift_id: string;
  day: string;
  slot: string;
  state: string;
  venue: string;
  allowance: number;
};
export default function Crew() {
  const [rows, set] = useState<Shift[]>([]),
    [error, notice] = useState(""),
    [logged, login] = useState(false),
    [revision, refresh] = useState(0);
  useEffect(() => {
    let current = true;
    async function load() {
      const { data } = await supabase.auth.getUser();
      if (!current || !data.user) return;
      login(true);
      const result = await supabase.rpc("wm_my_shifts");
      if (current) {
        set(result.data ?? []);
        if (result.error) notice("Gagal memuatkan jadual.");
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [revision]);
  async function reply(k: string, accept: boolean) {
    const { error } = await supabase.rpc("wm_reply", { k, accept });
    notice(
      error ? "Semak pertindihan syif dengan penyelia." : "Jawapan disimpan.",
    );
    refresh((n) => n + 1);
  }
  return (
    <main className="max-w-lg mx-auto p-6 space-y-5">
      <h1 className="font-bold text-2xl text-amber-400">Jadual krew Wak Man</h1>
      <p role="status">{error}</p>
      {!logged ? (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const { error } = await supabase.auth.signInWithPassword({
              email: String(f.get("email")),
              password: String(f.get("password")),
            });
            notice(error ? "Log masuk gagal." : "");
            refresh((n) => n + 1);
          }}
        >
          <label className="block">
            E-mel
            <input type="email" required name="email" className="wm-field" />
          </label>
          <label className="block">
            Kata laluan
            <input
              type="password"
              required
              name="password"
              className="wm-field"
            />
          </label>
          <button className="wm-action">Log masuk</button>
        </form>
      ) : (
        <>
          {!rows.length && (
            <p>Tiada syif dipaparkan. Semak pautan akaun dengan penyelia.</p>
          )}
          {rows.map((r) => (
            <article
              key={r.shift_id}
              className="bg-slate-900 p-5 rounded-xl space-y-3"
            >
              <h2>
                {r.day} · {r.slot} · {r.venue || "Semak lokasi dengan penyelia"}
              </h2>
              <p>
                {rm(r.allowance)} · {r.state}
              </p>
              {r.state === "invited" && (
                <div className="flex gap-4">
                  <button
                    className="wm-action"
                    onClick={() => reply(r.shift_id, true)}
                  >
                    Terima
                  </button>
                  <button onClick={() => reply(r.shift_id, false)}>
                    Tolak
                  </button>
                </div>
              )}
            </article>
          ))}
          <button
            onClick={async () => {
              await supabase.auth.signOut({ scope: "local" });
              set([]);
              login(false);
            }}
          >
            Log keluar
          </button>
        </>
      )}
    </main>
  );
}
