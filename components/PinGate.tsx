"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
export default function AdminAccess({
  children,
}: {
  children: React.ReactNode;
}) {
  const [role, setRole] = useState("loading"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setRole("recover");
        return;
      }
      setRole(session?.user.app_metadata.wm_role || "");
    });
    return () => subscription.unsubscribe();
  }, []);
  if (role === "recover")
    return (
      <main className="wm-login">
        <form
          className="max-w-sm mx-auto p-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const { error } = await supabase.auth.updateUser({
              password: String(new FormData(e.currentTarget).get("password")),
            });
            if (error) setError("Sila cuba lagi.");
            else await supabase.auth.signOut({ scope: "local" });
          }}
        >
          <h1 className="text-xl font-bold">Tetapkan semula kata laluan</h1>
          <label className="block">
            Kata laluan baharu
            <input
              className="wm-field"
              type="password"
              name="password"
              minLength={12}
              required
            />
          </label>
          <button className="wm-action">Simpan</button>
          {error}
        </form>
      </main>
    );
  if (role === "loading") return <p className="p-8">Menyemak sesi…</p>;
  if (["admin", "owner"].includes(role)) return children;
  return (
    <main className="wm-login">
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const data = new FormData(e.currentTarget);
          const {
            data: { user },
          } = await supabase.auth.signInWithPassword({
            email: String(data.get("email")).trim(),
            password: String(data.get("password")),
          });
          if (!user || !["owner", "admin"].includes(user.app_metadata.wm_role))
            setError("Log masuk gagal. Semak akaun dan akses pentadbir.");
          setBusy(false);
        }}
      >
        <p className="flex items-center gap-3 text-xs tracking-widest text-amber-800 font-bold">
          <Image
            src="/favicon.svg"
            alt=""
            width={44}
            height={44}
            className="rounded-full bg-slate-950 p-1"
          />
          WAK MAN CATERING
        </p>
        <h1 className="text-2xl font-bold">Portal pentadbir</h1>
        <label className="block">
          E-mel
          <input
            required
            type="email"
            autoComplete="username"
            name="email"
            className="wm-field"
          />
        </label>
        <label className="block">
          Kata laluan
          <input
            required
            type="password"
            autoComplete="current-password"
            name="password"
            className="wm-field"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="wm-action w-full" disabled={busy}>
          {busy ? "Menyemak…" : "Log masuk"}
        </button>
        <button
          type="button"
          onClick={async (e) => {
            const email = e.currentTarget.form?.querySelector("input");
            if (!email?.reportValidity()) return;
            await supabase.auth.resetPasswordForEmail(email.value, {
              redirectTo: location.origin + "/dashboard",
            });
            setError("Semak e-mel anda jika akaun berdaftar.");
          }}
        >
          Lupa kata laluan?
        </button>
        <Link href="/" className="block text-center">
          Kembali ke laman utama
        </Link>
      </form>
    </main>
  );
}
