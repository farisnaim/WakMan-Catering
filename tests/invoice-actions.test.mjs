import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("invoice cancellation, archive, restore and irreversible deletion", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const load = (p) => db.exec(readFileSync(p, "utf8"));
  await load("tests/schema.sql");
  await load("supabase/wm_upgrade.sql");
  await db.exec(`alter table auth.users add column encrypted_password text,add column last_sign_in_at timestamptz;
create table auth.sessions(id uuid,user_id uuid);
alter table orders add column deposit_paid numeric; alter table testimonials add column id int;`);
  await load("supabase/wm_staff.sql");
  await load("supabase/wm_invoice_actions.sql");
  const run = async (sql, args = []) => (await db.query(sql, args)).rows[0]?.v;
  await db.exec(
    "insert into customers(customer_name) values('Guest'); insert into invoices(id,customer_id,invoice_number,status,total_amount,balance_due,deposit_paid) values(3,1,'INV-3','unpaid',100,100,0),(4,1,'INV-4','unpaid',100,100,0)",
  );
  const action = (kind, confirmation = null, status = "unpaid", id = 3) =>
    run("select wm_invoice_action($1,$2,'demo',$3,$4,100,$5) v", [
      String(id),
      kind,
      "INV-" + id,
      status,
      confirmation,
    ]);
  await db.exec("set role anon");
  await assert.rejects(action("delete", "INV-3"), /permission denied/);
  await db.exec(
    "set role authenticated;set wm.identity='00000000-0000-0000-0000-000000000001'",
  );
  await assert.rejects(action("delete", "wrong"), /confirm number/);
  await assert.rejects(action("delete", "INV-3", "paid"), /stale invoice/);
  const link = await run("select wm_share('invoice','3') v");
  await action("cancel");
  assert.equal(await run("select wm_guest($1) v", [link]), null);
  await assert.rejects(
    run("select wm_pay('3','late',500,'cash')"),
    /cancelled/,
  );
  await action("archive", null, "cancelled");
  assert.equal(await run("select count(*)::int v from invoices where id=3"), 0);
  await run("select wm_archive('invoices','3','restore',true) v");
  assert.equal(
    await run("select status v from invoices where id=3"),
    "cancelled",
  );
  await action("delete", "INV-3", "cancelled");
  await run("select wm_pay('4','first',500,'cash')");
  await assert.rejects(
    action("cancel", null, "partial", 4),
    /payment protected/,
  );
  await run("select wm_pay('4','refund',-500,'cash','first')");
  await assert.rejects(
    action("delete", "INV-4", "unpaid", 4),
    /payment protected/,
  );
  await db.exec("reset role");
  assert.equal(await run("select count(*)::int v from invoices where id=3"), 0);
  assert.equal(
    await run(
      "select count(*)::int v from wm_private.events where event='delete' and item='3'",
    ),
    1,
  );
});
