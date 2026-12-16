import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { estimate, phoneMY } from "../lib/business.mjs";
test("pricing and Malaysian phone formats", () => {
  assert.equal(estimate(12.9, 49, 50), null);
  assert.equal(estimate(12.9, 50, 50), 64500);
  assert.equal(estimate(12.9, 300, 50), 387000);
  for (const phone of ["019-123 4567", "60191234567", "+60191234567"])
    assert.equal(phoneMY(phone), "+60191234567");
  assert.equal(phoneMY("123"), null);
});
test("isolated PostgreSQL roles, enquiries, reservations and ledger", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (s) => db.exec(s);
  const first = async (s) => (await db.query(s)).rows[0];
  await exec(readFileSync("tests/schema.sql", "utf8"));
  const migration = readFileSync("supabase/wm_upgrade.sql", "utf8");
  await exec(migration);
  await exec(migration);
  await exec("create table order_items(id int)");
  await exec(migration);
  assert.equal(
    (
      await first(
        "select relrowsecurity as enabled from pg_class where oid='public.order_items'::regclass",
      )
    ).enabled,
    true,
  );
  const enquiry =
    "select wm_enquire('00000000-0000-0000-0000-000000000009','1',50,64500,'Test','+60191234567',current_date+10,'12:00','Venue','')";
  await exec(
    `update menu_packages set wm_extras='[{"id":"a","name":"Drink","sen":100,"unit":"guest"}]'`,
  );
  await exec("set role anon");
  await assert.rejects(exec("select * from invoices"));
  await assert.rejects(exec(enquiry.replace("64500", "400")));
  await assert.rejects(exec(enquiry.slice(0, -1) + `,'{"a":1}')`));
  await exec(enquiry);
  await exec(enquiry);
  await assert.rejects(exec(enquiry.replace("Venue", "Other")));
  await exec(
    "set role authenticated;set wm.identity='00000000-0000-0000-0000-000000000001'",
  );
  assert.equal((await first("select count(*) n from wm_requests")).n, 1);
  const convert =
    "select wm_convert('00000000-0000-0000-0000-000000000009') id";
  assert.equal((await first(convert)).id, "1");
  assert.equal((await first(convert)).id, "1");
  await exec(
    "insert into wm_capacity values(current_date+10,1,100);insert into orders(customer_id,event_date,status) values(2,current_date+10,'pending');select wm_reserve('1',50,'verified');update orders set quotation_data='{}' where id=1",
  );
  await assert.rejects(exec("select wm_reserve('2',50,'verified')"));
  await exec(
    "insert into wm_resources values('Tray','unit',10);select wm_allocate('1','Tray',7);insert into wm_shifts(order_key,worker,day,state,allowance) values('1','W',current_date,'accepted',5000)",
  );
  await assert.rejects(exec("select wm_allocate('2','Tray',5)"));
  await assert.rejects(
    exec(
      "insert into wm_shifts(order_key,worker,day,state,allowance) values('2','W',current_date,'accepted',5000)",
    ),
  );
  await exec(
    "update orders set status='cancelled' where id=1;select wm_reserve('2',50,'verified')",
  );
  await exec("select wm_pay('1','A',54500,'cash')");
  await assert.rejects(exec("select wm_pay('1','A',54500,'cash')"));
  await exec("select wm_pay('1','B',-1000,'cash','A')");
  assert.equal(
    Number(
      (await first("select balance_due from invoices where id=1")).balance_due,
    ),
    10,
  );
  await assert.rejects(exec("select wm_pay('1','C',-54500,'cash','A')"));
  assert.equal(
    (
      await first(
        "select wm_month((now() at time zone 'Asia/Kuala_Lumpur')::date) as report",
      )
    ).report.ledger,
    53500,
  );
  await exec(
    "update customers set portal_email='Client@example.test' where id=1",
  );
  await exec(`insert into wm_shifts(order_key,worker,day,allowance) values('2','W',current_date,5000);
reset role; insert into auth.users values('00000000-0000-0000-0000-000000000003','{"wm_worker":"W"}',null,null,null);
set role authenticated;set wm.identity='00000000-0000-0000-0000-000000000003'`);
  assert.equal((await first("select count(*) n from wm_my_shifts()")).n, 2);
  await exec(
    "select wm_reply((select shift_id from wm_my_shifts() where state='invited'),true)",
  );
  assert.equal(
    (
      await first(
        "select count(*) n from wm_my_shifts() where state='accepted'",
      )
    ).n,
    1,
  );
  await exec("set wm.identity='00000000-0000-0000-0000-000000000002'");
  assert.equal((await first("select count(*) n from wm_my_shifts()")).n, 0);
  assert.equal((await first("select count(*) n from wm_receipts('1')")).n, 2);
  assert.equal((await first("select count(*) n from wm_receipts('2')")).n, 0);
  assert.deepEqual((await db.query("select id from invoices")).rows, [
    { id: 1 },
  ]);
  await assert.rejects(exec("select wm_pay('1','D',1000,'cash')"));
  assert.equal((await first("select count(*) n from wm_entries")).n, 0);
});
