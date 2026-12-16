import { operator } from "@/lib/operator";
import { createClient } from "@supabase/supabase-js";
export async function POST(req: Request) {
  const client = await operator(req, "owner");
  if (!client) return new Response(null, { status: 403 });
  const { op, args } = await req.json();
  if (!["invite", "resend"].includes(op))
    return new Response(null, { status: 400 });
  const { error } = await client.rpc("wm_manage", { op, args });
  if (error) return new Response(null, { status: 409 });
  const api = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const auth = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const site = api.startsWith("http://127.0.0.1:")
    ? "http://127.0.0.1:3000"
    : "https://wakmancatering.vercel.app";
  const result = await auth.auth.signInWithOtp({
    email: args.email.trim().toLowerCase(),
    options: { emailRedirectTo: site + "/dashboard", shouldCreateUser: true },
  });
  return new Response(null, { status: result.error ? 502 : 204 });
}
