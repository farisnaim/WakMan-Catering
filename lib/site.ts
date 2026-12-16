// Keep demo document tokens and authentication callbacks on the local emulator.
export const siteOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith(
  "http://127.0.0.1:",
)
  ? "http://127.0.0.1:3000"
  : "https://www.wakman.app";
