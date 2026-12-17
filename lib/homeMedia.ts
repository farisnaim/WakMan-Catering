import { supabase } from "./supabase";
export const bucket = "wm-home";
export const keys = ["hero", "poster", "video"] as const;
export type Key = (typeof keys)[number];
export type Media = Record<Key, string | null> & { revision: number };
export function mediaUrl(path: string | null | undefined) {
  return path
    ? supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
    : undefined;
}
export function readMedia() {
  return supabase
    .from("wm_home_media")
    .select("hero,poster,video,revision")
    .eq("id", 1)
    .single<Media>();
}
export function defaults(packageImage?: string) {
  return {
    hero: packageImage || "/favicon.svg",
    poster: "/thumbnail-vid.png",
    video: "/ads.MP4",
  };
}
