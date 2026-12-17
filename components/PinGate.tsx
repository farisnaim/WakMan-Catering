"use client";
import { siteOrigin } from "@/lib/site";
import SessionLoading from "./admin/SessionLoading";

import { Access, type Staff } from "./admin/Access";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
export default function AdminAccess({
  children,
}: {
  children: React.ReactNode;
}) {
  const [staff, setStaff] = useState<Staff | null>(null),
    [role, setRole] = useState("loading"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let current = 0,
      active = false,
      recovering = false;
    async function check() {
      const id = ++current;
      const { data, error } = await supabase.rpc("wm_identity");
      if (id !== current || recovering) return;
      if (error) {
        setStaff(null);
        setRole("");
        setError("Sambungan gagal. Cuba lagi.");
        return;
      }
      if (!data && active) {
        active = false;
        await supabase.auth.signOut({ scope: "local" });
        setError("Akses ditamatkan. Hubungi pemilik.");
        return;
      }
      active = !!data;
      setStaff(data);
      setRole(data?.role || "");
      if (!data) setError("Akaun ini tiada akses pentadbir.");
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      ++current;
      if (event === "PASSWORD_RECOVERY") {
        recovering = true;
        setRole("recover");
        return;
      }
      if (!session) {
        active = false;
        recovering = false;
        setStaff(null);
        setRole("");
        return;
      }
      if (!recovering) setTimeout(() => void check(), 0);
    });
    const refresh = () => {
      if (active && !recovering) void check();
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      ++current;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      subscription.unsubscribe();
    };
  }, []);
  if (role === "recover" || role === "pending")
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
            else {
              if (role === "pending") {
                const activated = await supabase.rpc("wm_identity", {
                  accept_invite: true,
                });
                if (activated.data?.role !== "admin") {
                  setError("Jemputan tamat atau tidak sah.");
                  return;
                }
              }
              await supabase.auth.signOut({ scope: "local" });
              setError("Kata laluan disimpan. Sila log masuk.");
            }
          }}
        >
          <h1 className="text-xl font-bold">
            {role === "pending"
              ? "Terima jemputan pentadbir"
              : "Tetapkan semula kata laluan"}
          </h1>
          <label className="block">
            Kata laluan baharu (minimum 12 aksara)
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
  if (role === "loading") return <SessionLoading />;
  if (staff && ["admin", "owner"].includes(role))
    return <Access.Provider value={staff}>{children}</Access.Provider>;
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
          if (!user) {
            void supabase
              .rpc("wm_login_notice", {
                address: String(data.get("email")).trim(),
              })
              .then(() => {});
            setError("Log masuk gagal. Semak akaun dan akses pentadbir.");
          }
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
            const { error } = await supabase.auth.resetPasswordForEmail(
              email.value,
              {
                redirectTo: siteOrigin + "/dashboard",
              },
            );
            setError(
              error
                ? "Gagal menghantar pautan. Cuba lagi kemudian."
                : "Semak e-mel anda jika akaun berdaftar.",
            );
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
