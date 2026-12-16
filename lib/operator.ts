import { createClient } from "@supabase/supabase-js";
export async function operator(request: Request) {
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
  return user && ["owner", "admin"].includes(user.app_metadata.wm_role)
    ? client
    : null;
}
