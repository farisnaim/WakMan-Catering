"use client";
import { siteOrigin } from "@/lib/site";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { rm } from "@/lib/business.mjs";
type Invoice = {
  id: number;
  slug: string;
  invoice_number: string;
  total_amount: number;
  status: string;
};
type Quote = { id: number; event_date: string; total_price: number };
type Records = { name: string; invoices: Invoice[]; quotes: Quote[] };
export default function Portal() {
  const [records, setRecords] = useState<Records>(),
    [logged, setLogged] = useState(false),
    [email, setEmail] = useState(""),
    [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">(
      "login",
    ),
    [show, setShow] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let revision = 0;
    async function load(current: number) {
      const { data: own, error } = await supabase.rpc("wm_customer");
      if (current !== revision) return;
      if (error || !own) {
        setNotice(
          "Tiada profil dipautkan. Hubungi Wak Man Catering untuk menyemak e-mel anda.",
        );
        return;
      }
      const [customer, invoices, quotes] = await Promise.all([
        supabase
          .from("customers")
          .select("customer_name")
          .eq("id", own)
          .single(),
        supabase
          .from("invoices")
          .select("id,slug,invoice_number,total_amount,status")
          .eq("customer_id", own)
          .order("created_at", { ascending: false }),
        supabase
          .from("orders")
          .select("id,event_date,total_price")
          .eq("customer_id", own)
          .not("quotation_data", "is", null)
          .order("created_at", { ascending: false }),
      ]);
      if (current !== revision) return;
      if (customer.error || invoices.error || quotes.error) {
        setNotice("Gagal memuatkan dokumen. Sila cuba lagi.");
        return;
      }
      setRecords({
        name: customer.data.customer_name,
        invoices: invoices.data,
        quotes: quotes.data,
      });
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") return;
      const current = ++revision;
      if (event === "PASSWORD_RECOVERY") {
        setMode("reset");
        setShow(false);
        setRecords(undefined);
        setLogged(false);
        setNotice("");
        return;
      }
      if (!session) setMode((old) => (old === "reset" ? "login" : old));
      setLogged(!!session);
      setRecords(undefined);
      if (session) {
        setNotice("");
        setTimeout(() => {
          if (current === revision) void load(current);
        }, 0);
      }
    });
    return () => {
      revision++;
      subscription.unsubscribe();
    };
  }, []);
  function switchMode(next: typeof mode) {
    setMode(next);
    setShow(false);
    setNotice("");
  }
  const title = {
    login: "Log masuk",
    signup: "Daftar akaun",
    forgot: "Hantar pautan tetapan semula",
    reset: "Simpan kata laluan baharu",
  }[mode];
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const password = String(
      new FormData(e.currentTarget).get("password") ?? "",
    );
    const address = email.trim().toLowerCase();
    const redirectTo = siteOrigin + "/portal-pelanggan";
    setBusy(true);
    setNotice("");
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo,
        });
        setNotice(
          error
            ? "Permintaan gagal. Cuba lagi kemudian."
            : "Jika akaun anda berdaftar, semak e-mel untuk menetapkan kata laluan.",
        );
        return;
      }
      if (mode === "reset" || mode === "signup") {
        if (Array.from(password).length < 8) {
          setNotice("Gunakan sekurang-kurangnya 8 aksara.");
          return;
        }
        if (mode === "reset") {
          const { error } = await supabase.auth.updateUser({ password });
          if (error) {
            setNotice(
              "Gagal menyimpan kata laluan. Cuba kata laluan baharu atau minta pautan lain.",
            );
            return;
          }
          await supabase.auth.signOut({ scope: "local" });
          switchMode("login");
          setNotice("Kata laluan disimpan. Sila log masuk semula.");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: address,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error)
          setNotice(
            "Pendaftaran gagal. Semak e-mel dan kata laluan atau cuba lagi kemudian.",
          );
        else if (!data.session) {
          switchMode("login");
          setNotice(
            "Semak e-mel untuk mengesahkan akaun. Jika sudah berdaftar, log masuk atau pilih Lupa kata laluan.",
          );
        }
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: address,
        password,
      });
      if (error)
        setNotice(
          error.code === "email_not_confirmed"
            ? "Sahkan e-mel anda sebelum log masuk."
            : "E-mel atau kata laluan salah. Sila cuba lagi.",
        );
    } catch {
      setNotice("Sambungan gagal. Sila cuba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="max-w-2xl mx-auto p-5 sm:p-10 space-y-6">
      <p className="text-amber-400 tracking-widest text-xs font-bold">
        PORTAL PELANGGAN
      </p>
      <h1 className="font-black text-3xl">Sebut harga, invois & resit</h1>
      {notice && <p role="status">{notice}</p>}
      {logged && mode !== "reset" ? (
        <>
          <button
            className="wm-action"
            onClick={async () => {
              await supabase.auth.signOut({ scope: "local" });
              setNotice("");
              switchMode("login");
            }}
          >
            Log keluar
          </button>
          {records && (
            <div className="space-y-4">
              <h2 className="font-bold text-xl">{records.name}</h2>
              <h3>Sebut harga ({records.quotes.length})</h3>
              {records.quotes.map((q) => (
                <Link
                  key={q.id}
                  className="block bg-slate-900 rounded-2xl p-5 break-words"
                  href={"/quote/" + q.id}
                >
                  #{q.id} · {q.event_date} · {rm(q.total_price * 100)} →
                </Link>
              ))}
              <h3>Invois & resit ({records.invoices.length})</h3>
              {records.invoices.map((i) => (
                <Link
                  key={i.id}
                  className="block bg-slate-900 rounded-2xl p-5 break-words"
                  href={"/inv/" + encodeURIComponent(i.slug || i.id)}
                >
                  {i.invoice_number} · {rm(i.total_amount * 100)} · {i.status}
                  <span className="block text-amber-300 mt-2">
                    Lihat invois & transaksi disahkan →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <form
            key={mode}
            onSubmit={submit}
            className="p-5 sm:p-7 bg-slate-900 text-white border border-slate-700 rounded-3xl space-y-4"
          >
            <h2 className="text-xl font-bold">{title}</h2>
            {mode === "forgot" && (
              <p>
                Pernah menggunakan kod e-mel? Masukkan e-mel yang sama untuk
                menetapkan kata laluan.
              </p>
            )}
            {mode !== "reset" && (
              <label className="block">
                E-mel yang didaftarkan dengan Wak Man
                <input
                  className="wm-field mt-2"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {mode !== "forgot" && (
              <div>
                <div className="flex justify-between gap-2">
                  <label htmlFor="customer-password">
                    {mode === "reset" ? "Kata laluan baharu" : "Kata laluan"}
                  </label>
                  <button
                    type="button"
                    className="text-sm text-amber-300"
                    aria-controls="customer-password"
                    onClick={() => setShow(!show)}
                  >
                    {show ? "Sembunyikan" : "Tunjukkan"}
                  </button>
                </div>
                <input
                  id="customer-password"
                  name="password"
                  className="wm-field mt-2"
                  required
                  type={show ? "text" : "password"}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "login" ? undefined : 8}
                />
                {mode !== "login" && (
                  <p className="mt-2 text-sm text-slate-300">
                    Sekurang-kurangnya 8 aksara. Sebarang gabungan aksara
                    dibenarkan.
                  </p>
                )}
              </div>
            )}
            <button className="wm-action w-full" disabled={busy}>
              {busy ? "Sila tunggu…" : title}
            </button>
            <div className="flex flex-wrap justify-between gap-3 text-amber-300 text-sm">
              {mode === "login" ? (
                <>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => switchMode("signup")}
                  >
                    Daftar akaun
                  </button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => switchMode("forgot")}
                  >
                    Lupa kata laluan?
                  </button>
                </>
              ) : (
                <button
                  disabled={busy}
                  type="button"
                  onClick={async () => {
                    if (mode === "reset")
                      await supabase.auth.signOut({ scope: "local" });
                    switchMode("login");
                  }}
                >
                  Kembali ke log masuk
                </button>
              )}
            </div>
          </form>
          <section className="rounded-2xl border border-amber-300/30 p-5 space-y-2">
            <h2 className="font-bold text-amber-300">Pelanggan tetamu</h2>
            <p>
              Buka pautan peribadi yang diberikan oleh Wak Man Catering untuk
              melihat dokumen tanpa mendaftar atau log masuk. Pautan sah selama
              7 hari. Jangan kongsi pautan anda.
            </p>
            <a
              className="inline-block underline"
              href="https://wa.me/601158681035"
            >
              Minta pautan melalui WhatsApp
            </a>
          </section>
        </>
      )}
    </main>
  );
}
