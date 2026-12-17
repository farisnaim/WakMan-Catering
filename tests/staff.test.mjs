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
  await exec(`create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,allowed_mime_types text[],file_size_limit bigint);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;
 grant all on storage.objects to authenticated,anon;
 create policy other_bucket on storage.objects for all using(true) with check(true);`);
  await exec(sql("supabase/wm_home_media.sql"));
  await exec(sql("supabase/wm_invoice_actions.sql"));
  await exec("set role anon");
  assert.equal(await one("select revision from wm_home_media"), 0);
  await assert.rejects(exec("update wm_home_media set revision=2"));
  await assert.rejects(
    exec("insert into storage.objects values('wm-home','invalid')"),
  );
  const as = (n) =>
    exec(
      `reset role;set wm.identity='00000000-0000-0000-0000-00000000000${n}'; set request.jwt.claims='{"session_id":"11111111-1111-1111-1111-111111111111"}';set role authenticated;`,
    );
  await as(1);
  await exec(
    "update wm_home_media set revision=1,poster='poster-00000000-0000-0000-0000-000000000001.png';insert into storage.objects values('wm-home','demo')",
  );
  await assert.rejects(
    exec("update wm_home_media set poster='https://example.com'"),
  );
  assert.equal((await one("select wm_identity()")).role, "owner");
  await exec(`insert into customers(customer_name,portal_email) values('Customer','client@example.test'),('Private',null);
insert into orders(customer_id,status,total_price) values(2,'pending',45);
select wm_manage('invite','{"name":"Staff","email":"staff@example.test","rights":["customers.view","customers.archive","dashboard.view","invoices.view","payments.view","payments.create"]}');
reset role;insert into auth.sessions values('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000003');`);
  await as(3);
  await exec("update wm_home_media set revision=2");
  assert.equal(await one("select revision from wm_home_media"), 1);
  await assert.rejects(
    exec("insert into storage.objects values('wm-home','test')"),
  );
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
  for (const a of ["cancel", "archive", "delete"])
    await assert.rejects(
      exec(
        "select wm_invoice_action('2','" +
          a +
          "','test','INV','unpaid',100,'INV')",
      ),
      /forbidden/,
    );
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
