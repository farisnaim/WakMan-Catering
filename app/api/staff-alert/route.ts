import { siteOrigin } from "@/lib/site";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
export async function POST(request: Request) {
  const { ticket } = await request.json().catch(() => ({}));
  if (typeof ticket !== "string" || !/^[0-9a-f-]{36}$/.test(ticket))
    return new Response(null, { status: 400 });
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data } = await client.rpc("wm_delivery", { ticket });
  if (!data) return new Response(null, { status: 404 });
  const labels: Record<string, string> = {
    invite: "Jemputan pentadbir",
    permissions: "Kebenaran diubah",
    disabled: "Akses ditamatkan",
    activated: "Akaun diaktifkan",
    booking: "Tempahan baharu",
    payment: "Bayaran diterima",
    refund: "Bayaran balik",
    archive: "Rekod diarkib",
    restore: "Rekod dipulihkan",
    login: "Log masuk",
    logout: "Log keluar",
    failed_login: "Laporan log masuk gagal",
    change: "Rekod dikemas kini",
  };
  const text =
    "Wak Man Catering • " +
    labels[data.event] +
    " #" +
    data.id +
    "\n" +
    new Date(data.at).toLocaleString("ms-MY", {
      timeZone: "Asia/Kuala_Lumpur",
    }) +
    "\n" + siteOrigin + "/dashboard/activity-logs";
  const { TELEGRAM_BOT_TOKEN, TELEGRAM_ADMIN_CHAT_ID, EMAIL_USER, EMAIL_PASS } =
    process.env;
  let ok = false;
  try {
    if (
      data.channel === "telegram" &&
      TELEGRAM_BOT_TOKEN &&
      TELEGRAM_ADMIN_CHAT_ID
    ) {
      const res = await fetch(
        "https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/sendMessage",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: TELEGRAM_ADMIN_CHAT_ID, text }),
          signal: AbortSignal.timeout(9000),
        },
      );
      ok = res.ok;
    } else if (data.channel === "email" && EMAIL_USER && EMAIL_PASS) {
      const smtp = nodemailer.createTransport({
        service: "gmail",
        auth: { user: EMAIL_USER, pass: EMAIL_PASS },
        connectionTimeout: 8000,
        socketTimeout: 9000,
      });
      await smtp.sendMail({
        from: EMAIL_USER,
        to: "farisnaimsss@gmail.com",
        subject: "Wak Man Catering • " + labels[data.event],
        text,
      });
      ok = true;
    }
  } catch {
    ok = false;
  }
  await client.rpc("wm_delivery", { ticket, result: ok ? "sent" : "failed" });
  return new Response(null, { status: ok ? 204 : 502 });
}
