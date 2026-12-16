import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("owner, scoped staff, archive, money, customer, stale session and invitation boundaries", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const exec = (s) => db.exec(s);
  const one = async (s) => Object.values((await db.query(s)).rows[0])[0];
  const sql = (p) => readFileSync(p, "utf8");
  await exec(sql("tests/schema.sql"));
  await exec(`alter table auth.users add column encrypted_password text default 'dummy',add column last_sign_in_at timestamptz;
alter table orders add column deposit_paid numeric;
alter table testimonials add column id int;
create table auth.sessions(id uuid,user_id uuid);
update auth.users set email='owner@example.test',email_confirmed_at=now() where email is null;
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-000000000003','staff@example.test',now());`);
  await exec(sql("supabase/wm_upgrade.sql"));
  await exec(sql("supabase/wm_staff.sql"));
  await exec(sql("supabase/wm_staff.sql"));
  const as = (n) =>
    exec(
      `reset role;set wm.identity='00000000-0000-0000-0000-00000000000${n}'; set request.jwt.claims='{"session_id":"11111111-1111-1111-1111-111111111111"}';set role authenticated;`,
    );
  await as(1);
  assert.equal((await one("select wm_identity()")).role, "owner");
  await exec(`insert into customers(customer_name,portal_email) values('Customer','client@example.test'),('Private',null);
insert into orders(customer_id,status,total_price) values(2,'pending',45);
select wm_manage('invite','{"name":"Staff","email":"staff@example.test","rights":["customers.view","customers.archive","dashboard.view","invoices.view","payments.view","payments.create"]}');
reset role;insert into auth.sessions values('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000003');`);
  await as(3);
  assert.equal((await one("select wm_identity()")).role, "pending");
  assert.equal(await one("select wm_can('staff')"), false);
  assert.equal((await one("select wm_identity(true)")).role, "admin");
  assert.equal(await one("select count(*) from customers"), 2);
  assert.equal(await one("select count(*) from orders"), 0);
  assert.equal(await one("select wm_month(current_date)->'sales'"), null);
  await assert.rejects(exec("select wm_manage('list')"));
  await assert.rejects(exec("delete from customers"));
  await assert.rejects(
    exec("insert into customers(customer_name) values('Forbidden')"),
  );
  await exec("select wm_archive('customers','2','duplicate')");
  assert.equal(await one("select count(*) from customers"), 1);
  await assert.rejects(
    exec("select wm_archive('customers','2','restore',true)"),
  );
  await exec("select wm_pay('1','staff-test',100,'Cash')");
  await assert.rejects(
    exec("select wm_pay('1','staff-refund',-100,'Cash','staff-test')"),
  );
  await assert.rejects(exec("select wm_share('invoice','1',false)"));
  await as(2);
  assert.equal(await one("select count(*) from customers"), 1);
  assert.equal(await one("select count(*) from invoices"), 1);
  assert.equal(await one("select wm_identity()"), null);
  await as(1);
  await exec(`select wm_archive('customers','2','restored',true);
select wm_manage('disable','{"email":"staff@example.test"}')`);
  assert.equal(await one("select count(*) from customers"), 2);
  assert.ok(
    (await one("select wm_manage('logs')")).some((x) => x.event === "disabled"),
  );
  await as(3);
  assert.equal(await one("select wm_can('staff')"), false);
  assert.equal(await one("select count(*) from customers"), 0);
  await exec("reset role");
  assert.equal(await one("select count(*) from auth.sessions"), 0);
});
