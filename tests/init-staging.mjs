// This script never opens a network connection. It uses the isolated fixture only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const email = process.env.WM_OWNER_EMAIL?.trim().toLowerCase();
assert.ok(email?.includes("@"), "Set WM_OWNER_EMAIL in .env.staging.local");
const db = new PGlite(".wm-staging");
try {
  if (
    !(await db.query("select to_regclass('public.customers') as existing"))
      .rows[0].existing
  ) {
    await db.exec(readFileSync("tests/schema.sql", "utf8"));
  }
  await db.exec(readFileSync("supabase/wm_upgrade.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_documents.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_item_sections.sql", "utf8"));
  await db.query(
    "update auth.users set email=$1,email_confirmed_at=now() where id='00000000-0000-0000-0000-000000000001' and raw_app_meta_data->>'wm_role'='owner'",
    [email],
  );
  await db.exec(`
insert into customers(customer_name,portal_email) select 'Demo Guest',null where not exists(select from customers where customer_name='Demo Guest');
insert into customers(customer_name,portal_email) select 'Demo Email','client@example.test' where not exists(select from customers where customer_name='Demo Email');
update invoices set invoice_number='TEST-'||id, invoice_date=current_date where invoice_number is null;
insert into orders(customer_id,status,event_date,total_price,quotation_data)
select id,'pending',current_date+10,645,'{"items":[{"item_name":"Demo","qty":50,"unit_price":12.90}],"total_price":645}' from customers c where not exists(select from orders where customer_id=c.id);
set role authenticated;
set wm.identity='00000000-0000-0000-0000-000000000001';`);
  assert.equal((await db.query("select wm_admin() ok")).rows[0].ok, true);
  if (!(await db.query("select reference from wm_payments")).rows.length)
    await db.exec("select wm_pay('1','DEMO-ONLY',500,'Test')");
  await db.exec("set wm.identity='00000000-0000-0000-0000-000000000002'");
  assert.equal((await db.query("select wm_customer() k")).rows[0].k, "2");
  console.log(
    "Local staging ready. Verified simulated owner and email customer. No production connection.",
  );
} finally {
  await db.close();
}
