import { createClient } from "@supabase/supabase-js";
export async function operator(request: Request, permission: string) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const {
    data: { user },
  } = await client.auth.getUser(authorization.slice(7));
  if (!user) return null;
  const { data } = await client.rpc("wm_can", { permission });
  return data === true ? client : null;
}
