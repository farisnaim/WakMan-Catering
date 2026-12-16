// Only run against an explicitly selected non-production Supabase staging project.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import assert from "node:assert/strict";
const {
  WM_OWNER_EMAIL,
  WM_STAGING_REF,
  WM_STAGING_SERVICE_KEY,
  WM_STAGING_OWNER_ID,
} = parseEnv(readFileSync(".env.staging.local", "utf8"));
const live = parseEnv(
  readFileSync(".env.local", "utf8"),
).NEXT_PUBLIC_SUPABASE_URL;
assert.match(
  WM_STAGING_REF ?? "",
  /^[a-z0-9]{20}$/,
  "Set WM_STAGING_REF first",
);
assert.ok(
  live && !new URL(live).hostname.startsWith(WM_STAGING_REF + "."),
  "Refusing live project",
);
assert.ok(
  WM_STAGING_SERVICE_KEY && WM_STAGING_OWNER_ID && WM_OWNER_EMAIL,
  "Missing authorised staging configuration",
);
const { admin } = createClient(
  "https://" + WM_STAGING_REF + ".supabase.co",
  WM_STAGING_SERVICE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } },
).auth;
async function verified() {
  const { data, error } = await admin.getUserById(WM_STAGING_OWNER_ID);
  const user = data?.user;
  assert.ok(
    !error &&
      user?.email_confirmed_at &&
      user.email?.toLowerCase() === WM_OWNER_EMAIL.trim().toLowerCase(),
    "Expected verified owner email",
  );
  return user;
}
const user = await verified();
if (user.app_metadata.wm_role !== "owner") {
  const { error } = await admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, wm_role: "owner" },
  });
  assert.ok(!error, "Staging role assignment failed");
}
assert.equal((await verified()).app_metadata.wm_role, "owner");
console.log("Staging owner confirmed. Sign in again for a fresh session.");
