"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { modules, finances, sections, useAccess, archiveRow } from "./Access";
type Member = {
  email: string;
  name: string;
  phone: string;
  state: string;
  expires: string;
  last: string;
  rights: string[];
};
type Entry = {
  at: string;
  event: string;
  item: string;
  subject: string;
  id: number;
  who: string;
  detail: Record<string, unknown>;
  delivery?: Record<string, string>;
  entity: string;
  reason: string;
};
const empty: Member = {
  email: "",
  name: "",
  phone: "",
  state: "",
  expires: "",
  last: "",
  rights: [],
};
const events: Record<string, string> = {
  invite: "Jemputan",
  activated: "Pengaktifan",
  permissions: "Kebenaran",
  disabled: "Penyahaktifan",
  booking: "Tempahan",
  payment: "Bayaran",
  refund: "Bayaran balik",
  archive: "Arkib",
  restore: "Pemulihan",
  login: "Log masuk",
  logout: "Log keluar",
  failed_login: "Laporan log masuk gagal",
  change: "Perubahan rekod",
};
const sources: Record<string, [string, string]> = {
  customers: ["Pelanggan", "customer_name"],
  orders: ["Tempahan & sebut harga", "order_number"],
  invoices: ["Invois", "invoice_number"],
  wm_payments: ["Pembayaran & resit", "reference"],
  waiter_applications: ["Krew", "full_name"],
  menu_packages: ["Pakej", "name"],
  testimonials: ["Testimoni", "customer_name"],
  notifications: ["Pemberitahuan", "title"],
};
const stamp = (s: string) =>
  s
    ? new Date(s).toLocaleString("ms-MY", { timeZone: "Asia/Kuala_Lumpur" })
    : "—";
const state = (s: Member) =>
  s.state === "active"
    ? "Aktif"
    : s.state === "disabled"
      ? "Tidak aktif"
      : Date.parse(s.expires) < Date.now()
        ? "Jemputan tamat"
        : "Menunggu pengesahan";
function Matrix({
  rights,
  update,
}: {
  rights: string[];
  update?: (r: string[]) => void;
}) {
  function toggle(k: string) {
    const [m, a] = k.split(".");
    const next = new Set(rights);
    if (next.has(k)) {
      next.delete(k);
      if (k === "orders.view")
        for (const p of next)
          if (/^(board|calendar|quotes)\./.test(p)) next.delete(p);
      if (k === "orders.edit")
        for (const p of ["board.edit", "quotes.edit", "quotes.create"])
          next.delete(p);
      if (k === "invoices.view")
        for (const p of next) if (p.startsWith("payments.")) next.delete(p);
      if (["invoices.view", "payments.view", "payments.create"].includes(k))
        next.delete("finance.refund");
      if (k === "dashboard.view")
        for (const p of next)
          if (p.startsWith("finance.") && p !== "finance.refund")
            next.delete(p);
      if (a === "view")
        for (const p of next) if (p.startsWith(m + ".")) next.delete(p);
    } else {
      next.add(k);
      if (m !== "finance") next.add(m + ".view");
      if (["calendar", "board", "quotes"].includes(m)) next.add("orders.view");
      if ((m === "quotes" && a !== "view") || k === "board.edit")
        next.add("orders.edit");
      if (m === "payments") next.add("invoices.view");
      if (m === "finance") next.add("dashboard.view");
      if (k === "finance.refund") {
        next.add("payments.create");
        next.add("payments.view");
        next.add("invoices.view");
      }
    }
    update?.([...next]);
  }
  const box = (k: string, label: string) => (
    <input
      type="checkbox"
      aria-label={label}
      disabled={!update}
      checked={rights.includes(k)}
      onChange={() => toggle(k)}
    />
  );
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Modul</th>
              {["Lihat", "Cipta", "Edit", "Arkib"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(modules).map(([key, [name, ops]]) => (
              <tr key={key}>
                <td>{name}</td>
                {["view", "create", "edit", "archive"].map((a) => (
                  <td key={a}>
                    {ops.includes(a[0])
                      ? box(key + "." + a, name + " " + a)
                      : "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-600">
        Tempahan merangkumi harga dan data sebut harga. Arkib tempahan turut
        mengarkibkan sebut harga. Kalendar dan Kanban menggunakan data tempahan.
        Resit mengikut lejar pembayaran. Pengurusan krew termasuk elaun.
      </p>
      <h3>Akses kewangan</h3>
      <div className="grid sm:grid-cols-2 gap-3">
        {Object.entries(finances).map(([k, v]) => (
          <label key={k}>
            {box("finance." + k, v)} {v}
          </label>
        ))}
      </div>
    </div>
  );
}
export default function StaffConsole({ section }: { section: string }) {
  const { owner, user, can } = useAccess();
  const [rows, setRows] = useState<Member[]>([]),
    [draft, setDraft] = useState<Member | null>(null),
    [logs, setLogs] = useState<Entry[]>([]),
    [prefs, setPrefs] = useState<Record<string, string[]>>({}),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false),
    [q, search] = useState(""),
    [event, filter] = useState(""),
    [page, go] = useState(0),
    [version, reload] = useState(0),
    [source, pick] = useState("orders"),
    [choices, choose] = useState<{ id: string; label: string }[]>([]),
    [alerts, show] = useState(false);
  const visible = Object.keys(sources).filter(
    (k) =>
      can(
        (
          {
            menu_packages: "menu",
            testimonials: "reviews",
            wm_payments: "payments",
            waiter_applications: "crew",
          } as Record<string, string>
        )[k] + ".archive",
      ) || can(k + ".archive"),
  );
  const target = visible.includes(source) ? source : visible[0];
  const people = ["admins", "permissions"].includes(section);
  useEffect(() => {
    let current = true;
    if (owner && section !== "profile") {
      const op = people
        ? "list"
        : section === "archive"
          ? "archived"
          : section === "notification-settings"
            ? "preferences"
            : alerts
              ? "alerts"
              : "logs";
      void supabase
        .rpc("wm_manage", { op, args: { page, event } })
        .then(({ data, error }) => {
          if (!current) return;
          if (error) {
            tell("Gagal memuatkan data.");
            return;
          }
          if (people) setRows(data);
          else if (op === "preferences") setPrefs(data);
          else setLogs(data);
        });
    }
    return () => {
      current = false;
    };
  }, [owner, section, people, version, event, page, alerts]);
  useEffect(() => {
    if (section !== "archive" || !target) return;
    let current = true;
    const col = sources[target][1],
      id = target === "wm_payments" ? "reference" : "id";
    void supabase
      .from(target)
      .select(id === col ? id : id + "," + col)
      .order(id, { ascending: false })
      .range(page * 40, page * 40 + 39)
      .then(({ data, error }) => {
        if (!current) return;
        if (error) tell("Gagal memuatkan rekod.");
        choose(
          ((data ?? []) as unknown as Record<string, string>[]).map((r) => ({
            id: String(r[id]),
            label: r[col],
          })),
        );
      });
    return () => {
      current = false;
    };
  }, [section, target, version, page]);
  async function run(fn: () => Promise<string>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      tell(await fn());
      setDraft(null);
    } catch (e) {
      tell(e instanceof Error ? e.message : "Gagal menyimpan perubahan.");
    } finally {
      wait(false);
      reload((n) => n + 1);
    }
  }
  async function save(
    op: string,
    args: Partial<Member> & { event?: string; channels?: string[] },
  ) {
    await run(async () => {
      if (op === "invite" || op === "resend") {
        const { data } = await supabase.auth.getSession();
        const res = await fetch("/api/staff-invite", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + data.session?.access_token,
          },
          body: JSON.stringify({ op, args }),
        });
        if (!res.ok)
          throw Error(
            res.status === 502
              ? "Akaun menunggu. E-mel gagal dihantar. Cuba Hantar semula selepas satu minit."
              : "Semak alamat e-mel atau rekod pendua.",
          );
        return "Pautan jemputan dihantar. Buka e-mel untuk menetapkan kata laluan.";
      }
      const { error } = await supabase.rpc("wm_manage", { op, args });
      if (error) throw Error("Perubahan gagal. Semak kebenaran dan butiran.");
      return "Perubahan disimpan.";
    });
  }
  const pager = (count: number) => (
    <div className="flex gap-4 items-center">
      <button disabled={!page} onClick={() => go(page - 1)}>
        ← Sebelum
      </button>
      <span>{page + 1}</span>
      <button disabled={count < 40} onClick={() => go(page + 1)}>
        Seterusnya →
      </button>
    </div>
  );
  if (!owner && section !== "profile" && section !== "archive") return null;
  return (
    <div className="staff space-y-5">
      <header>
        <p className="uppercase tracking-widest text-xs text-slate-500 font-semibold">
          Wak Man Catering / {owner ? "Super Admin" : "Pentadbir"}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold mt-1">
          {sections[section]}
        </h1>
      </header>
      {owner && (
        <nav className="flex flex-wrap gap-2">
          {Object.entries(sections).map(([k, label]) => (
            <Link
              className={
                section === k
                  ? "wm-action"
                  : "rounded-xl bg-white border border-slate-200 px-3 py-3"
              }
              key={k}
              href={"/dashboard/" + k}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {notice && (
        <p
          role="status"
          className="sticky top-24 z-10 rounded-xl bg-slate-900 p-4 text-white"
        >
          {notice}
        </p>
      )}
      {section === "profile" && user && (
        <section>
          <h2>{user.name}</h2>
          <p>
            {user.email} · {user.phone}
          </p>
          {owner ? (
            <p>Super Admin · Akses penuh</p>
          ) : (
            <Matrix rights={user.rights} />
          )}
          <button onClick={() => supabase.auth.signOut({ scope: "local" })}>
            Log keluar
          </button>
        </section>
      )}
      {people && !draft && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Pentadbir", rows.length],
              ["Aktif", rows.filter((r) => r.state === "active").length],
              ["Jemputan", rows.filter((r) => r.state === "pending").length],
            ].map(([l, n]) => (
              <div className="rounded-2xl bg-slate-900 text-white p-4" key={l}>
                {l}
                <strong className="block text-2xl text-amber-300">{n}</strong>
              </div>
            ))}
          </div>
          <section>
            <div className="flex gap-3 flex-wrap">
              <input
                className="wm-field flex-1 basis-48"
                placeholder="Cari nama atau e-mel"
                aria-label="Cari pentadbir"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <button
                className="wm-action"
                onClick={() => {
                  tell("");
                  setDraft(empty);
                }}
              >
                + Jemput pentadbir
              </button>
            </div>
            {!rows.length && (
              <p>
                Belum ada pentadbir tambahan. Jemput ahli pasukan dan pilih
                akses mereka.
              </p>
            )}
            {rows
              .filter((r) =>
                (r.name + " " + r.email)
                  .toLowerCase()
                  .includes(q.toLowerCase()),
              )
              .map((r) => (
                <article key={r.email}>
                  <div>
                    <strong>{r.name}</strong> · {state(r)}
                    <p>{r.email}</p>
                    <small>Log masuk terakhir · {stamp(r.last)}</small>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => {
                        tell("");
                        setDraft(r);
                      }}
                    >
                      Edit akses
                    </button>
                    {r.state !== "active" && (
                      <button
                        disabled={busy}
                        onClick={() => save("resend", { email: r.email })}
                      >
                        {r.state === "disabled"
                          ? "Jemput semula"
                          : "Hantar semula"}
                      </button>
                    )}
                    {r.state !== "disabled" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Tamatkan akses dan semua sesi " + r.email + "?",
                          ) && save("disable", { email: r.email })
                        }
                      >
                        Nyahaktif
                      </button>
                    )}
                  </div>
                </article>
              ))}
          </section>
        </>
      )}
      {draft && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save(draft.state ? "edit" : "invite", draft);
          }}
        >
          <h2>{draft.state ? "Edit pentadbir" : "Jemput pentadbir"}</h2>
          {(["name", "email", "phone"] as const).map((k, i) => (
            <label className="block" key={k}>
              {["Nama penuh", "E-mel", "Telefon"][i]}
              <input
                className="wm-field"
                required={k !== "phone"}
                type={k === "email" ? "email" : "text"}
                disabled={k === "email" && !!draft.state}
                value={draft[k]}
                onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
          <Matrix
            rights={draft.rights}
            update={(rights) => setDraft({ ...draft, rights })}
          />
          <div className="flex gap-2">
            <button disabled={busy} className="wm-action">
              {draft.state ? "Simpan kebenaran" : "Hantar jemputan"}
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() => setDraft(null)}
            >
              Batal
            </button>
          </div>
        </form>
      )}
      {section === "notification-settings" && (
        <section>
          <h2>Saluran pemberitahuan</h2>
          <p>
            E-mel kepada pemilik, Telegram ke kumpulan pentadbir. Papan pemuka
            memaparkan pemberitahuan dalam Log aktiviti.
          </p>
          {Object.entries(prefs).map(([key, channels]) => (
            <article key={key}>
              <strong>{events[key]}</strong>
              <div className="flex gap-3 flex-wrap">
                {["dashboard", "telegram", "email"].map((c, i) => (
                  <label key={c}>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={channels.includes(c)}
                      onChange={(e) =>
                        save("preferences.save", {
                          event: key,
                          channels: e.target.checked
                            ? [...channels, c]
                            : channels.filter((x) => x !== c),
                        })
                      }
                    />{" "}
                    {["Dashboard", "Telegram", "E-mel"][i]}
                  </label>
                ))}
              </div>
            </article>
          ))}
        </section>
      )}
      {section === "activity-logs" && (
        <section>
          <div className="flex flex-wrap gap-3 items-center">
            <select
              aria-label="Jenis aktiviti"
              className="wm-field max-w-xs"
              value={event}
              onChange={(e) => {
                filter(e.target.value);
                go(0);
              }}
            >
              <option value="">Semua aktiviti</option>
              {Object.entries(events).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={alerts}
                onChange={(e) => {
                  show(e.target.checked);
                  go(0);
                }}
              />{" "}
              Pemberitahuan sahaja
            </label>
            <button onClick={() => reload((n) => n + 1)}>Muat semula</button>
          </div>
          {logs.map((l) => (
            <article key={l.id}>
              <div>
                <strong>
                  #{l.id} · {events[l.event]} · {l.subject} {l.item}
                </strong>
                <p>
                  {l.who || "Sistem / awam"} · {stamp(l.at)}
                </p>
                {l.delivery && (
                  <p>
                    {Object.entries(l.delivery)
                      .map(([k, v]) => k + " · " + v)
                      .join(" / ")}
                  </p>
                )}
                <details>
                  <summary>Butiran</summary>
                  <pre className="whitespace-pre-wrap text-xs">
                    {JSON.stringify(l.detail, null, 2)}
                  </pre>
                </details>
              </div>
            </article>
          ))}
          {!logs.length && <p>Tiada aktiviti.</p>}
          {pager(logs.length)}
        </section>
      )}
      {section === "archive" && (
        <>
          {owner && (
            <section>
              <h2>Rekod diarkib</h2>
              {!logs.length && <p>Arkib kosong.</p>}
              {logs.map((l) => (
                <article key={l.entity + l.item}>
                  <div>
                    <strong>
                      {sources[l.entity]?.[0]} #{l.item}
                    </strong>
                    <p>
                      {l.reason} · {stamp(l.at)}
                    </p>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const reason_ = prompt(
                          "Sebab pemulihan (minimum 3 aksara)",
                        );
                        if (!reason_) return "";
                        const { error } = await supabase.rpc("wm_archive", {
                          entity_: l.entity,
                          item_: l.item,
                          restore_: true,
                          reason_,
                        });
                        if (error) throw Error("Gagal memulihkan rekod.");
                        return "Rekod dipulihkan.";
                      })
                    }
                  >
                    Pulihkan
                  </button>
                </article>
              ))}
            </section>
          )}
          <section>
            <h2>Arkibkan rekod aktif</h2>
            <p>
              Arkib tidak membatalkan bayaran atau mengubah jumlah lejar. Pautan
              tetamu yang ditarik balik perlu dijana semula.
            </p>
            <select
              className="wm-field"
              aria-label="Modul"
              value={target}
              onChange={(e) => {
                choose([]);
                pick(e.target.value);
                go(0);
              }}
            >
              {Object.entries(sources)
                .filter(([k]) => visible.includes(k))
                .map(([k, [v]]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
            {choices.map((c) => (
              <article key={c.id}>
                <span>
                  #{c.id} · {c.label}
                </span>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () =>
                      (await archiveRow(target, c.id))
                        ? "Rekod diarkibkan."
                        : "",
                    )
                  }
                >
                  Arkib
                </button>
              </article>
            ))}
            {pager(choices.length)}
          </section>
        </>
      )}
    </div>
  );
}
