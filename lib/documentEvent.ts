import { supabase } from "@/lib/supabase";

// Use only fields explicitly marked for the event. Free-form booking notes may be private.
export async function documentEvent(orderId: number, details?: string | null) {
  const { data } = await supabase
    .from("wm_requests")
    .select("venue,slot")
    .eq("order_key", String(orderId))
    .maybeSingle();
  const time = details
    ?.match(
      /^[\s*•-]*(?:masa|waktu)(?: majlis| penghantaran)?\s*[:：]\s*([^\r\n]+)/im,
    )?.[1]
    ?.trim();
  const venue = details
    ?.match(
      /^[\s*•-]*(?:lokasi|tempat|alamat penghantaran)(?: majlis| penghantaran)?\s*[:：]\s*([^\r\n]+)/im,
    )?.[1]
    ?.trim();
  return { time: data?.slot?.slice(0, 5) || time, venue: data?.venue || venue };
}
