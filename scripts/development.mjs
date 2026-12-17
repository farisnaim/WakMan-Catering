import { createBackend, createPgliteEngine } from "tinbase";
import { serve, FsStorageDriver } from "tinbase/node";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { resolve } from "node:path";

const dir = resolve(".wm-development");
mkdirSync(dir, { recursive: true });
const settings = dir + "/local.env";
if (!existsSync(settings))
  writeFileSync(
    settings,
    "JWT=" +
      randomBytes(48).toString("hex") +
      "\nPASSWORD=" +
      randomBytes(24).toString("hex") +
      "\n",
    { flag: "wx", mode: 0o600 },
  );
const { JWT, PASSWORD } = parseEnv(readFileSync(settings, "utf8"));
const email = existsSync(".env.staging.local")
  ? parseEnv(readFileSync(".env.staging.local", "utf8")).WM_OWNER_EMAIL
  : "owner@example.test";
const api = "http://127.0.0.1:54321",
  site = "http://127.0.0.1:3000";
const sql = (path) => readFileSync(path, "utf8");
const backend = await createBackend({
  engine: await createPgliteEngine(dir + "/db"),
  jwtSecret: JWT,
  apiExternalUrl: api,
  siteUrl: site,
  storageDriver: new FsStorageDriver(dir + "/files"),
});
try {
  await backend.migrate([
    { name: "20261215000100_base", sql: sql("scripts/development.sql") },
  ]);
  await backend.db.exec(sql("supabase/wm_upgrade.sql"));
  await backend.db.exec(sql("supabase/wm_documents.sql"));
  await backend.db.exec(sql("supabase/wm_item_sections.sql"));
  await backend.db.exec(sql("supabase/wm_staff.sql"));
  await backend.db.exec(sql("supabase/wm_home_media.sql"));
  await backend.db.exec(sql("supabase/wm_invoice_edit.sql"));
  await backend.db.exec(sql("supabase/wm_invoice_actions.sql"));
  await backend.db
    .exec(`drop policy if exists wm_files_local on storage.objects;
create policy wm_files_local on storage.objects for all to authenticated using(public.wm_admin()) with check(public.wm_admin());`);
  const admin = createClient(api, backend.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => backend.fetch(new Request(input, init)) },
  }).auth.admin;
  const users = await admin.listUsers();
  if (users.error) throw users.error;
  if (!users.data.users.some((u) => u.email === email)) {
    const result = await admin.createUser({
      email,
      password: PASSWORD,
      email_confirm: true,
      app_metadata: { wm_role: "owner" },
    });
    if (result.error) throw result.error;
  }
  if (
    !(await backend.db.query("select id from customers limit 1")).rows.length
  ) {
    await backend.db.exec(`begin;
insert into customers(customer_name,portal_email) values('Tetamu Demo',null),('Pelanggan Demo','client@example.test');
insert into orders(customer_id,status,event_date,total_price,quotation_data) select id,'pending',current_date+14,645,'{"items":[{"item_name":"Pakej Kasih Sayang WM","qty":50,"unit_price":12.90}],"total_price":645}' from customers;
insert into invoices(order_id,customer_id,invoice_number,invoice_date,event_date,due_date,subtotal,total_amount,deposit_paid,balance_due,status,slug,items_data)
select id,customer_id,'DEMO-'||id,current_date,event_date,current_date+7,645,645,100,545,'partial','demo-'||id,quotation_data->'items' from orders;
insert into wm_payments(reference,invoice_key,amount,method) select 'DEMO-'||id,id::text,10000,'Demo' from invoices;
commit;`);
  }
  const server = await serve(backend, { host: "127.0.0.1", port: 54321 });
  console.log("Local development database ready. Local mail:", api + "/inbox");
  const app = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3000"],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: api,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: backend.anonKey,
        SUPABASE_SERVICE_ROLE_KEY: backend.serviceRoleKey,
        NEXT_PUBLIC_APP_URL: site,
        TELEGRAM_BOT_TOKEN: "",
        TELEGRAM_ADMIN_CHAT_ID: "",
        TELEGRAM_WEBHOOK_SECRET: "",
        EMAIL_USER: "",
        EMAIL_PASS: "",
        CRON_SECRET: "",
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
        VAPID_PRIVATE_KEY: "",
      },
    },
  );
  app.on("exit", async (code) => {
    await server.close();
    await backend.close();
    process.exitCode = code ?? 0;
  });
} catch (error) {
  console.error(error.message, error.detail ?? "");
  await backend.close();
  process.exitCode = 1;
}
