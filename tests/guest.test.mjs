import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("guest documents and verified email accounts stay separate", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(readFileSync("tests/schema.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_upgrade.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_documents.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_item_sections.sql", "utf8"));
  await db.exec(`alter table auth.users add column encrypted_password text,add column last_sign_in_at timestamptz;
  create table auth.sessions(id uuid,user_id uuid);
  alter table orders add column deposit_paid numeric; alter table testimonials add column id int;`);
  await db.exec(readFileSync("supabase/wm_staff.sql", "utf8"));
  await db.exec(readFileSync("supabase/wm_invoice_edit.sql", "utf8"));
  await db.exec(`insert into customers(customer_name,portal_email) values('Guest',null),('Email','client@example.test');
 insert into orders(customer_id,quotation_data) values(1,'{"items":[{"item_name":"Rice","qty":2,"unit_price":10,"private":"hidden","mode":"pax","members":[{"item_name":"Nasi","private":"hidden","qty":1,"unit_price":0}]}],"total_price":25,"delivery_fee":5,"serving_type":"Bufet"}');
 update invoices set serving_type='Pek',invoice_number='INV-TEST',items_data='[{"description":"Rice","qty":2,"unit_price":10}]' where id=1;`);
  const run = async (sql, args = []) => (await db.query(sql, args)).rows[0]?.v;
  const operator = () =>
    db.exec(
      "set role authenticated;set wm.identity='00000000-0000-0000-0000-000000000001'",
    );
  const issue = (kind) => run("select wm_share($1,'1') v", [kind]);
  const open = (key) => run("select wm_guest($1) v", [key]);
  await operator();
  await run("select wm_pay('1','DEMO',500,'cash')");
  const quote = await issue("quote"),
    invoice = await issue("invoice"),
    receipt = await issue("receipt");
  assert.equal(await run("select wm_share('invoice','2') v"), "email");
  await db.exec("set role anon");
  await assert.rejects(issue("invoice"));
  await assert.rejects(run("select * from wm_links"));
  assert.equal(await open("1"), null);
  assert.equal((await open(quote)).items[0].members[0].item_name, "Nasi");
  assert.equal((await open(quote)).items[0].mode, "pax");
  assert.equal((await open(quote)).delivery, 5);
  assert.equal((await open(quote)).servingType, "Bufet");
  assert.equal((await open(invoice)).servingType, "Pek");
  assert.equal((await open(quote)).items[0].name, "Rice");
  assert.ok(!JSON.stringify(await open(quote)).includes("hidden"));
  assert.equal((await open(invoice)).transactions, undefined);
  assert.equal((await open(receipt)).transactions[0].sen, 500);
  assert.equal((await open(receipt)).balance, undefined);
  await operator();
  const snapshot = () =>
    run(
      "select jsonb_build_object('serving_type',serving_type,'delivery_fee',delivery_fee,'total_amount',total_amount,'deposit_paid',deposit_paid,'balance_due',balance_due,'status',status) v from invoices where id=1",
    );
  const change = (before, fee, confirm = false) =>
    run("select wm_edit_invoice('1','Bufet',$1,$2,$3) v", [
      fee,
      JSON.stringify(before),
      confirm,
    ]);
  const old = await snapshot();
  await db.exec("set role anon");
  await assert.rejects(change(old, 12));
  await operator();
  await change(old, 12);
  await assert.rejects(change(old, 15));
  await change(await snapshot(), 15);
  assert.equal((await open(invoice)).total, 660);
  assert.equal((await open(invoice)).balance, 555);
  assert.equal((await open(invoice)).servingType, "Bufet");
  assert.equal((await open(receipt)).transactions.length, 1);
  await db.exec(
    "reset role;delete from wm_payments where invoice_key='1'; update invoices set status='paid',balance_due=0 where id=1",
  );
  await operator();
  const legacy = await snapshot();
  await assert.rejects(change(legacy, 20));
  await change(legacy, 20, true);
  assert.equal((await snapshot()).balance_due, 5);
  await assert.rejects(change(await snapshot(), 10));
  await issue("invoice");
  assert.equal(await open(invoice), null);
  await run("select wm_share('receipt','1',true)");
  assert.equal(await open(receipt), null);
  await db.exec(
    "reset role;update wm_links set expires=now()-interval '1 day'",
  );
  assert.equal(await open(quote), null);
  await operator();
  const guest = await issue("invoice");
  await db.exec(
    "update customers set portal_email='new@example.test' where id=1",
  );
  assert.equal(await open(guest), null);
  await db.exec("set wm.identity='00000000-0000-0000-0000-000000000002'");
  assert.equal(await run("select wm_customer() v"), "2");
  await assert.rejects(issue("invoice"));
  await db.exec(
    "reset role;update auth.users set email_confirmed_at=null where email='client@example.test'",
  );
  assert.equal(await run("select wm_customer() v"), null);
});

import { documentTotals } from "../lib/business.mjs";
test("delivery is added once before deducting deposit", () => {
  const items = [{ qty: 3, unit_price: 10.1 }];
  assert.deepEqual(documentTotals(items, 5.15, 10), {
    itemTotal: 30.3,
    subtotal: 35.45,
    balance: 25.45,
  });
  assert.equal(documentTotals(items).subtotal, 30.3);
});
