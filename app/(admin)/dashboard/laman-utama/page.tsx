"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import {
  bucket,
  defaults,
  keys,
  mediaUrl,
  readMedia,
  type Key,
  type Media,
} from "@/lib/homeMedia";

const titles = {
  hero: "Gambar utama",
  poster: "Thumbnail video",
  video: "Video promosi",
};
const imageTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
type Changes = Partial<Record<Key, File | null>>;

function usePreview(file?: File | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return file ? url : undefined;
}

async function playable(file: File) {
  const url = URL.createObjectURL(file);
  try {
    if (file.type !== "video/mp4") {
      const image = new window.Image();
      image.src = url;
      await image.decode();
    } else
      await new Promise<void>((resolve, reject) => {
        const clip = document.createElement("video");
        clip.preload = "metadata";
        clip.onloadedmetadata = () => (clip.videoWidth ? resolve() : reject());
        clip.onerror = () => reject();
        clip.src = url;
      });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function LandingSettings() {
  const [saved, setSaved] = useState<Media | null>(null);
  const [fallback, setFallback] = useState(defaults());
  const [draft, setDraft] = useState<Changes>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([
      readMedia(),
      supabase
        .from("menu_packages")
        .select("images")
        .eq("is_active", true)
        .order("price_per_pax")
        .limit(3),
    ])
      .then(([result, menu]) => {
        if (!result.data) {
          setFailed(true);
          return;
        }
        setSaved(result.data);
        setFallback(
          defaults(menu.data?.find((p) => p.images?.length)?.images[0]),
        );
      })
      .catch(() => setFailed(true));
  }, []);
  const source = (k: Key) =>
    draft[k] === null ? fallback[k] : mediaUrl(saved?.[k]) || fallback[k];
  const hero = usePreview(draft.hero) || source("hero");
  const poster = usePreview(draft.poster) || source("poster");
  const video = usePreview(draft.video) || source("video");
  const changed = keys.filter((k) => k in draft);
  function change(k: Key, value?: File | null) {
    setMessage("");
    setDraft((current) => {
      const next = { ...current };
      if (value === undefined || (!value && !saved?.[k])) delete next[k];
      else next[k] = value;
      return next;
    });
  }
  async function choose(k: Key, file: File) {
    const movie = k === "video";
    const limit = movie ? 50 : 5;
    if (
      !(movie ? file.type === "video/mp4" : imageTypes[file.type]) ||
      !file.size ||
      file.size > limit * 1024 * 1024
    ) {
      setMessage(
        titles[k] +
          ": pilih " +
          (movie ? "MP4" : "JPG, PNG atau WebP") +
          " sehingga " +
          limit +
          " MB.",
      );
      return;
    }
    setBusy("Menyemak fail…");
    try {
      await playable(file);
      change(k, file);
    } catch {
      setMessage("Fail tidak dapat dibuka. Pilih fail lain.");
    } finally {
      setBusy("");
    }
  }
  async function publish() {
    if (!saved || busy || !changed.length) return;
    setMessage("");
    const next = { ...saved, revision: saved.revision + 1 };
    const store = supabase.storage.from(bucket);
    const uploaded: string[] = [];
    let submitting = false;
    try {
      for (const k of changed) {
        const file = draft[k];
        if (!file) {
          next[k] = null;
          continue;
        }
        setBusy("Memuat naik " + titles[k].toLowerCase() + "…");
        const path =
          k +
          "-" +
          crypto.randomUUID() +
          "." +
          (k === "video" ? "mp4" : imageTypes[file.type]);
        const { error } = await store.upload(path, file, {
          contentType: file.type,
          upsert: false,
        });
        if (error) throw error;
        uploaded.push(path);
        next[k] = path;
      }
      submitting = true;
      setBusy("Menyimpan…");
      const result = await supabase
        .from("wm_home_media")
        .update(next)
        .eq("id", 1)
        .eq("revision", saved.revision)
        .select("revision")
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) {
        setMessage(
          "Tetapan telah berubah. Muat semula halaman untuk melihat versi terkini.",
        );
        if (uploaded.length) await store.remove(uploaded);
        return;
      }
      setSaved(next);
      setDraft({});
      setMessage(
        "Perubahan sudah disiarkan. Buka laman utama untuk menyemak paparan.",
      );
      const old = changed.map((k) => saved[k]).filter((v): v is string => !!v);
      if (old.length) {
        const { error } = await store.remove(old);
        if (error)
          setMessage("Perubahan disiarkan. Fail lama masih ada di storan.");
      }
    } catch {
      if (!submitting && uploaded.length) await store.remove(uploaded);
      setMessage(
        submitting
          ? "Semak semula laman utama sebelum mencuba lagi. Simpanan tidak dapat disahkan."
          : "Muat naik gagal. Semak sambungan, saiz fail dan kebenaran storan.",
      );
    } finally {
      setBusy("");
    }
  }
  if (!saved)
    return (
      <p role="status">
        {failed
          ? "Tetapan tidak dapat dimuatkan. Semak akses dan konfigurasi Supabase."
          : "Memuatkan tetapan…"}
      </p>
    );
  function controls(k: Key) {
    if (!saved) return null;
    const movie = k === "video";
    const file = draft[k];
    return (
      <div className="space-y-2">
        <h3 className="font-bold text-slate-900">{titles[k]}</h3>
        <p className="text-xs leading-5 text-slate-600">
          {movie
            ? "MP4 sehingga 50 MB. Gunakan H.264 untuk keserasian pelayar."
            : (k === "hero" ? "Nisbah 5:4" : "Nisbah 16:9") +
              " · JPG, PNG atau WebP sehingga 5 MB."}
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <label className="cursor-pointer rounded-lg bg-slate-900 text-white text-sm font-semibold px-4 py-2 focus-within:ring-2 focus-within:ring-amber-400">
            {file || (!(k in draft) && saved[k]) ? "Tukar fail" : "Pilih fail"}
            <input
              type="file"
              aria-label={titles[k]}
              className="sr-only"
              accept={movie ? "video/mp4" : "image/jpeg,image/png,image/webp"}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void choose(k, f);
              }}
            />
          </label>
          {saved[k] && file !== null && (
            <button
              className="text-sm underline text-blue-800 p-2"
              onClick={() => change(k, null)}
            >
              Guna asal
            </button>
          )}
          {k in draft && (
            <button
              className="text-sm underline text-slate-700 p-2"
              onClick={() => change(k)}
            >
              Batal perubahan
            </button>
          )}
        </div>
        <p className="text-xs break-all text-slate-600">
          {file
            ? file.name + " · " + (file.size / 1048576).toFixed(2) + " MB"
            : file === null
              ? "Akan kembali kepada paparan asal"
              : saved[k]
                ? "Fail pilihan sedang digunakan"
                : "Paparan asal"}
        </p>
      </div>
    );
  }
  return (
    <section className="space-y-5 pb-8">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <h1 className="font-bold text-2xl text-slate-900">
            Tetapan Laman Utama
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Semak pratonton dahulu. Fail pilihan akan dipaparkan kepada umum
            selepas disimpan.
          </p>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className="text-sm font-bold text-blue-800 underline"
        >
          Lihat laman utama ↗
        </a>
      </div>
      <fieldset
        disabled={!!busy}
        className="grid lg:grid-cols-2 gap-5 items-start min-w-0"
      >
        <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 min-w-0">
          <h2 className="text-lg font-bold">Bahagian pembukaan</h2>
          <Image
            unoptimized
            src={hero}
            width={1000}
            height={800}
            alt="Pratonton gambar utama"
            className="aspect-[5/4] w-full rounded-2xl object-cover bg-slate-900"
          />
          {controls("hero")}
          <p className="text-xs text-slate-600">
            Paparan asal menggunakan gambar pakej aktif atau logo Wak Man.
          </p>
        </div>
        <div className="space-y-4 bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 min-w-0">
          <h2 className="text-lg font-bold">Suasana majlis</h2>
          <video
            key={video + poster}
            className="aspect-video w-full bg-black rounded-2xl"
            poster={poster}
            controls
            playsInline
            preload="none"
            src={video}
            aria-label="Pratonton video promosi"
          />
          {controls("poster")}
          <hr className="border-slate-200" />
          {controls("video")}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
        <p role="status" className="text-sm text-slate-700 flex-1 min-w-40">
          {busy ||
            message ||
            (changed.length
              ? changed.length + " perubahan belum disimpan"
              : "Tiada perubahan")}
        </p>
        <button
          className="wm-action disabled:opacity-50"
          disabled={!!busy || !changed.length}
          onClick={publish}
        >
          Simpan perubahan
        </button>
      </div>
    </section>
  );
}
