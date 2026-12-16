-- Run in staging first. Requires the existing Wak Man schema and Supabase Auth.
begin;
create or replace function public.wm_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'wm_role' in ('owner','admin') and (banned_until is null or banned_until<now()))
$$;
create or replace function public.wm_phone(p text) returns text language sql immutable as $$
 select regexp_replace(regexp_replace(p,'[^0-9]','','g'),'^0','60')
$$;
-- An empty email means guest-only. Only an operator can associate an email.
alter table public.customers add column if not exists portal_email text;
create unique index if not exists wm_unique_email on public.customers(lower(trim(portal_email))) where portal_email is not null;
create or replace function public.wm_customer() returns text language sql stable security definer set search_path='' as $$
 select min(c.id::text) from public.customers c join auth.users u on u.id=auth.uid()
 and u.email_confirmed_at is not null and lower(trim(c.portal_email))=lower(trim(u.email))
 where nullif(trim(u.email),'') is not null and (u.banned_until is null or u.banned_until<now()) having count(*)=1
$$;

-- One active high-entropy capability per guest document. Store only the hash.
create table if not exists public.wm_links(
 kind text check(kind in ('quote','invoice','receipt')), doc text, customer_key text not null,
 fingerprint bytea unique not null, expires timestamptz not null, primary key(kind,doc));
alter table public.wm_links enable row level security;
revoke all on public.wm_links from public,anon,authenticated;
create or replace function public.wm_clear_links() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.portal_email is not distinct from new.portal_email then return null; end if;
 delete from public.wm_links where customer_key=old.id::text;
 return null;
end $$;
drop trigger if exists wm_clear_links on public.customers;
create trigger wm_clear_links after update of portal_email or delete on public.customers for each row execute function public.wm_clear_links();

create or replace function public.wm_share(kind_in text,key_in text,withdraw boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare customer text; token text; account text;
begin
 if not public.wm_admin() then raise exception 'forbidden'; end if;
 if withdraw then delete from public.wm_links where kind=kind_in and doc=key_in; return 'revoked'; end if;
 if kind_in='quote' then
 select customer_id::text into customer from public.orders where id::text=key_in and quotation_data is not null;
 elsif kind_in in ('invoice','receipt') then
 select customer_id::text into customer from public.invoices where id::text=key_in and
 (kind_in='invoice' or exists(select from public.wm_payments where invoice_key=key_in));
 end if;
 select portal_email into strict account from public.customers where id::text=customer for update;
 if account is not null then return 'email'; end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into public.wm_links values(kind_in,key_in,customer,sha256(convert_to(token,'UTF8')),now()+interval '7 days')
 on conflict(kind,doc) do update set fingerprint=excluded.fingerprint,expires=excluded.expires,customer_key=excluded.customer_key;
 return token;
end $$;

create or replace function public.wm_guest(ticket text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l public.wm_links%rowtype; customer text; payload jsonb; lines jsonb;
begin
 if ticket is null or ticket !~ '^[0-9a-f]{64}$' then return null; end if;
 select * into l from public.wm_links where fingerprint=sha256(convert_to(ticket,'UTF8')) and expires>now();
 if not found then return null; end if;
 select customer_name into customer from public.customers where id::text=l.customer_key and portal_email is null;
 if not found then return null; end if;
 if l.kind='quote' then
 select jsonb_build_object('number',coalesce(to_jsonb(o)->>'order_number',o.id::text),'day',o.event_date,
 'total',coalesce(o.quotation_data->>'total_price',o.total_price::text),'expiry',o.quotation_data->>'expiry'),
 o.quotation_data->'items' into payload,lines from public.orders o
 where o.id::text=l.doc and o.customer_id::text=l.customer_key and o.quotation_data is not null;
 elsif l.kind='invoice' then
 select jsonb_build_object('number',i.invoice_number,'day',i.invoice_date,'due',i.due_date,'delivery',i.delivery_fee,
 'total',i.total_amount,'paid',i.deposit_paid,'balance',i.balance_due,'status',i.status),i.items_data::jsonb into payload,lines
 from public.invoices i where i.id::text=l.doc and i.customer_id::text=l.customer_key;
 else
 select jsonb_build_object('number',i.invoice_number,'transactions',
 (select jsonb_agg(jsonb_build_object('time',p.created_at,'sen',p.amount,'method',p.method,'reference',p.reference) order by p.created_at)
 from public.wm_payments p where p.invoice_key=l.doc)) into payload
 from public.invoices i where i.id::text=l.doc and i.customer_id::text=l.customer_key;
 end if;
 if payload is null then return null; end if;
 if jsonb_typeof(lines)='string' then lines:=(lines#>>'{}')::jsonb; end if;
 return payload||jsonb_build_object('kind',l.kind,'name',customer,'items',
 (select coalesce(jsonb_agg(jsonb_build_object('name',coalesce(row->>'item_name',row->>'description',row->>'name'),
 'qty',coalesce(row->>'qty',row->>'quantity'),'price',coalesce(row->>'unit_price',row->>'price'),'total',coalesce(row->>'total_price',row->>'amount'))),'[]'::jsonb)
 from jsonb_array_elements(case when jsonb_typeof(lines)='array' then lines else '[]'::jsonb end) row));
end $$;
revoke all on function public.wm_share(text,text,boolean) from public,anon;
grant execute on function public.wm_share(text,text,boolean) to authenticated;
grant execute on function public.wm_guest(text) to anon,authenticated;
alter table menu_packages add column if not exists wm_extras jsonb not null default '[]';
create table if not exists public.wm_requests(
 ref uuid primary key,created_at timestamptz default now(),package_key text not null,package_name text not null,
 guests int not null check(guests between 1 and 100000),expected bigint not null check(expected>0),
 contact varchar(120) not null check(length(trim(contact))>0),mobile text not null check(mobile ~ '^\+601[0-9]{8,9}$'),
 day date not null,slot time not null,venue varchar(120) not null check(length(trim(venue))>0),notes varchar(500),
 order_key text unique,closed boolean default false);
create table if not exists public.wm_entries(
 id uuid primary key default gen_random_uuid(),order_key text not null,kind text not null check(kind in ('cost','task','crew','supply','equipment','reminder')),
 label varchar(180) not null,amount bigint not null default 0 check(amount>=0),done boolean default false,
 due date,created_at timestamptz default now(),actor uuid default auth.uid());
create table if not exists public.wm_payments(
 reference varchar(100) primary key check(length(trim(reference))>0),invoice_key text not null,amount bigint not null check(amount<>0),
 method varchar(80) not null,reversal_of text references public.wm_payments(reference),created_at timestamptz default now(),actor uuid default auth.uid());
create table if not exists public.wm_versions(
 id bigint generated always as identity primary key,order_key text not null,snapshot jsonb not null,created_at timestamptz default now(),actor uuid default auth.uid());
create table if not exists public.wm_capacity(day date primary key,maximum int not null check(maximum>=0),max_guests int check(max_guests>=0));
create table if not exists public.wm_reservations(order_key text primary key,day date not null,guests int not null check(guests>0),approval text not null check(length(trim(approval))>0),actor uuid default auth.uid());
create table if not exists public.wm_shifts(
 id uuid primary key default gen_random_uuid(),order_key text not null,worker text not null,day date not null,
 state text not null default 'invited' check(state in ('invited','accepted','declined','present','paid')),
 allowance bigint not null check(allowance>=0),unique(order_key,worker));
create unique index if not exists wm_busy on wm_shifts(worker,day) where state in ('accepted','present','paid');
create table if not exists public.wm_resources(
 resource text primary key,unit text not null,available numeric not null check(available>=0));
create table if not exists public.wm_allocations(
 resource text references wm_resources(resource),order_key text,quantity numeric not null check(quantity>0),primary key(resource,order_key));
create table if not exists public.wm_reminder_runs(day date primary key,started timestamptz default now());
alter table wm_reservations add column if not exists crew int default 0 check(crew>=0);
-- A restrictive boundary also applies where legacy permissive policies exist.
do $$
declare t text; extra text;
begin
foreach t in array array['wm_shifts','wm_resources','wm_allocations','wm_reminder_runs','customers','invoices','orders','order_items','notifications','push_subscriptions','waiter_applications','wm_requests','wm_entries','wm_payments','wm_versions','wm_capacity','wm_reservations'] loop
-- Older installations may have separate line items. Invoice production uses items_data.
if t='order_items' and to_regclass('public.order_items') is null then continue; end if;
extra:=case when t='customers' then 'id::text=public.wm_customer()' when t in ('orders','invoices') then 'customer_id::text=public.wm_customer()' else 'false' end;
execute format('alter table public.%I enable row level security',t);
execute format('drop policy if exists wm_read on public.%I',t);
execute format('drop policy if exists wm_boundary on public.%I',t);
execute format('drop policy if exists wm_operator on public.%I',t);
execute format('create policy wm_boundary on public.%I as restrictive for select to anon,authenticated using (public.wm_admin() or %s)',t,extra);
execute format('create policy wm_read on public.%I for select to authenticated using (public.wm_admin() or %s)',t,extra);
execute format('create policy wm_operator on public.%I for all to authenticated using (public.wm_admin()) with check (public.wm_admin())',t);
execute format('revoke all on public.%I from anon,authenticated',t);
execute format('grant select on public.%I to authenticated',t);
if t not in ('wm_payments','wm_versions','wm_reservations','wm_allocations','wm_reminder_runs') then
execute format('grant insert,update,delete on public.%I to authenticated',t);
end if;
execute format('drop policy if exists wm_insert on public.%I',t);
execute format('drop policy if exists wm_update on public.%I',t);
execute format('drop policy if exists wm_delete on public.%I',t);
if t='waiter_applications' then
execute format('grant insert on public.%I to anon',t);
execute format('create policy wm_insert on public.%I for insert to anon,authenticated with check(true)',t);
else
execute format('create policy wm_insert on public.%I as restrictive for insert to anon,authenticated with check(public.wm_admin())',t);
end if;
execute format('create policy wm_update on public.%I as restrictive for update to anon,authenticated using(public.wm_admin()) with check(public.wm_admin())',t);
execute format('create policy wm_delete on public.%I as restrictive for delete to anon,authenticated using(public.wm_admin())',t);
end loop;
end $$;
create or replace function public.wm_enquire(ref uuid,package_key text,guests int,expected bigint,contact text,mobile text,day date,slot time,venue text,notes text,choices jsonb default '{}')
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p menu_packages%rowtype; addon jsonb; units integer; extras bigint:=0; description text:=''; selected int:=0;
begin
if exists(select from wm_requests r where r.ref=$1) then
if not exists(select from wm_requests r where r.ref=$1 and r.mobile=$6 and r.package_key=$2 and r.guests=$3 and r.expected=$4 and r.day=$7 and r.slot=$8 and r.venue=$9 and r.contact=$5 and r.notes is not distinct from $10) then raise exception 'reference_conflict';end if;
return;
end if;
select * into p from menu_packages where id::text=$2 and is_active for share;
if not found then raise exception 'price_changed'; end if;
for addon in select value from jsonb_array_elements(p.wm_extras) loop
if choices ? (addon->>'id') then
units:=(choices->>(addon->>'id'))::integer;
if units is null or units<1 or units>10000 or (addon->>'unit'<>'item' and units<>1) then raise exception 'quantity';end if;
if addon->>'unit'='guest' then units:=guests; end if;
extras:=extras+units::bigint*(addon->>'sen')::bigint;
description:=description||' · '||(addon->>'name')||' × '||units;
selected:=selected+1;
end if;
end loop;
if selected<>(select count(*) from jsonb_object_keys(choices)) or guests<p.minimum_pax or expected is distinct from round(p.price_per_pax::numeric*100)*guests+extras or day<(now() at time zone 'Asia/Kuala_Lumpur')::date then raise exception 'price_changed'; end if;
perform pg_advisory_xact_lock(hashtext(mobile));
if (select count(*) from wm_requests r where r.mobile=$6 and created_at>now()-interval '1 hour')>=5 then raise exception 'limit'; end if;
insert into wm_requests(ref,package_key,package_name,guests,expected,contact,mobile,day,slot,venue,notes)
values($1,$2,p.name||description,$3,$4,$5,$6,$7,$8,$9,$10) on conflict do nothing;
end $$;
create or replace function public.wm_convert(request_id uuid) returns text language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare r wm_requests%rowtype; c customers.id%type; o orders.id%type;
begin
if not wm_admin() then raise exception 'forbidden'; end if;
select * into strict r from wm_requests where ref=request_id and not closed for update;
if r.order_key is not null then return r.order_key; end if;
perform pg_advisory_xact_lock(hashtext(r.mobile));
select id into c from customers where wm_phone(customer_phone)=wm_phone(r.mobile) and lower(trim(customer_name))=lower(trim(r.contact)) order by id limit 1;
if c is null then insert into customers(customer_name,customer_phone) values(r.contact,r.mobile) returning id into c; end if;
insert into orders(customer_id,event_date,order_details,status,total_price)
values(c,r.day,concat_ws(' · ',r.package_name,r.guests||' pax',r.slot,r.venue,r.notes),'pending',r.expected/100.0) returning id into o;
update orders set quotation_data=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('id',r.ref,'item_name',r.package_name||' ('||r.guests||' pax)','qty',1,'unit_price',r.expected/100.0)),'total_price',r.expected/100.0,'notes','Anggaran awal. Penghantaran belum disahkan.') where id=o;
update wm_requests set order_key=o::text where ref=request_id;
return o::text;
end $$;
create or replace function public.wm_reserve(k text,n int,reason text) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare d date; cap wm_capacity%rowtype;
begin
if not wm_admin() then raise exception 'forbidden'; end if;
select event_date::date into strict d from orders where id::text=k and status not in ('cancelled','canceled') for update;
insert into wm_capacity(day,maximum) values(d,3) on conflict do nothing;
select * into cap from wm_capacity where day=d for update;
if (select count(*) from orders o where o.event_date::date=d and o.id::text<>k and (o.status in ('approved','confirmed','invoiced','processing') or exists(select from wm_reservations where order_key=o.id::text)))>=cap.maximum
or (select coalesce(sum(guests),0) from wm_reservations where day=d and order_key<>k)+n>cap.max_guests then raise exception 'capacity'; end if;
insert into wm_reservations(order_key,day,guests,approval,actor) values(k,d,n,reason,auth.uid()) on conflict(order_key) do update set day=d,guests=n,approval=reason,actor=auth.uid();
update orders set status='processing' where id::text=k and status='pending';
end $$;
create or replace function public.wm_history() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
if new.status in ('processing','confirmed','approved') and new.status is distinct from old.status and not exists(select from wm_reservations where order_key=new.id::text) then raise exception 'Sahkan slot dalam Operasi majlis dahulu';end if;
if new.quotation_data is not null and new.quotation_data is distinct from old.quotation_data then
insert into wm_versions(order_key,snapshot) values(new.id::text,to_jsonb(new.quotation_data)); end if;
if new.status in ('cancelled','canceled') or new.event_date is distinct from old.event_date then delete from wm_allocations where order_key=new.id::text;update wm_shifts set state='declined' where order_key=new.id::text and state in ('invited','accepted'); delete from wm_reservations where order_key=new.id::text; end if;
return new;
end $$;
drop trigger if exists wm_history on public.orders;
create trigger wm_history after update on public.orders for each row execute function public.wm_history();
create or replace function public.wm_pay(k text,ref text,sen bigint,via text,original text default null) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare i invoices%rowtype; paid numeric;
begin
if not wm_admin() then raise exception 'forbidden'; end if;
select * into strict i from invoices where id::text=k for update;
if i.status='cancelled' then raise exception 'cancelled';end if;
if (sen<0)<>(original is not null) or (sen<0 and not exists(select from wm_payments p where p.reference=original and p.invoice_key=k and p.amount>0 and p.amount+(select coalesce(sum(amount),0) from wm_payments where reversal_of=original)>=-sen)) then raise exception 'invalid refund'; end if;
paid:=coalesce(i.deposit_paid,0)+sen/100.0;
if paid<0 then raise exception 'invalid balance'; end if;
insert into wm_payments(reference,invoice_key,amount,method,reversal_of) values(trim(ref),k,sen,via,original);
update invoices set deposit_paid=paid,balance_due=total_amount-paid,status=case when paid>=total_amount then 'paid' when paid>0 then 'partial' else 'unpaid' end where id=i.id;
end $$;
create or replace function public.wm_allocate(k text,item text,qty numeric) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare stock numeric;
begin
if not wm_admin() then raise exception 'forbidden'; end if;
perform 1 from orders where id::text=k and status<>'cancelled' for update;
if not found then raise exception 'order unavailable'; end if;
select available into strict stock from wm_resources where resource=item for update;
if qty=0 then delete from wm_allocations where resource=item and order_key=k;return;end if;
if qty+(select coalesce(sum(quantity),0) from wm_allocations where resource=item and order_key<>k)>stock then raise exception 'stock'; end if;
insert into wm_allocations values(item,k,qty) on conflict(resource,order_key) do update set quantity=qty;
end $$;
create or replace function public.wm_shift_cost() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
if new.state='declined' then delete from wm_entries where id=new.id;
else
insert into wm_entries(id,order_key,kind,label,amount,done,due)
values(new.id,new.order_key,'crew','Elaun · '||new.worker,new.allowance,new.state='paid',new.day)
on conflict(id) do update set amount=new.allowance,done=new.state='paid';
end if;
return new;
end $$;
drop trigger if exists wm_shift_cost on wm_shifts;
create trigger wm_shift_cost after insert or update on wm_shifts for each row execute function wm_shift_cost();
create or replace function public.wm_invoice_guard() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
if exists(select from wm_payments where invoice_key=old.id::text) then raise exception 'invoice has ledger entries'; end if;
return old;
end $$;
drop trigger if exists wm_invoice_guard on invoices;
create trigger wm_invoice_guard before delete on invoices for each row execute function wm_invoice_guard();
do $$
declare t text; visible text;
begin
foreach t in array array['menu_packages','testimonials','waiter_page_settings'] loop
visible:=case t when 'menu_packages' then 'is_active' when 'testimonials' then 'is_approved' else 'true' end;
execute format('alter table public.%I enable row level security',t);
execute format('revoke all on public.%I from anon,authenticated',t);
execute format('grant select on public.%I to anon,authenticated',t);
execute format('grant insert,update,delete on public.%I to authenticated',t);
execute format('drop policy if exists wm_public on public.%I',t);
execute format('drop policy if exists wm_operator on public.%I',t);
execute format('drop policy if exists wm_restrict on public.%I',t);
execute format('drop policy if exists wm_publish on public.%I',t);
execute format('drop policy if exists wm_write on public.%I',t);
execute format('drop policy if exists wm_remove on public.%I',t);
execute format('create policy wm_public on public.%I for select to anon,authenticated using(%s)',t,visible);
execute format('create policy wm_operator on public.%I for all to authenticated using(wm_admin()) with check(wm_admin())',t);
execute format('create policy wm_restrict on public.%I as restrictive for select to anon,authenticated using(wm_admin() or %s)',t,visible);
execute format('create policy wm_write on public.%I as restrictive for update to anon,authenticated using(wm_admin()) with check(wm_admin())',t);
execute format('create policy wm_remove on public.%I as restrictive for delete to anon,authenticated using(wm_admin())',t);
if t='testimonials' then
grant insert on public.testimonials to anon;
drop policy if exists wm_review on public.testimonials;
create policy wm_review on public.testimonials for insert to anon,authenticated with check(is_approved=false);
create policy wm_publish on public.testimonials as restrictive for insert to anon,authenticated with check(wm_admin() or is_approved=false);
else
execute format('create policy wm_publish on public.%I as restrictive for insert to anon,authenticated with check(wm_admin())',t);
end if;
end loop;
end $$;
create or replace function public.wm_receipts(k text) returns table(reference text,amount bigint,method text,created_at timestamptz) language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
select p.reference::text,p.amount,p.method::text,p.created_at from wm_payments p join invoices i on i.id::text=p.invoice_key
where p.invoice_key=k and (wm_admin() or i.customer_id::text=wm_customer()) order by p.created_at
$$;
create or replace function public.wm_my_shifts() returns table(shift_id uuid,day date,allowance bigint,state text,venue text,slot time) language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
select s.id,s.day,s.allowance,s.state,r.venue::text,r.slot from wm_shifts s join auth.users u on u.id=auth.uid()
left join wm_requests r on r.order_key=s.order_key
where u.raw_app_meta_data->>'wm_worker'=s.worker and (u.banned_until is null or u.banned_until<now()) order by s.day desc
$$;
create or replace function public.wm_reply(k uuid,accept boolean) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
update wm_shifts set state=case when accept then 'accepted' else 'declined' end
where id=k and state='invited' and exists(select from wm_my_shifts() where shift_id=k);
if not found then raise exception 'unavailable';end if;
end $$;
create or replace function public.wm_month(start_day date) returns jsonb language sql stable set search_path=pg_catalog,public,pg_temp as $$
with period as (select start_day as a,(start_day+interval '1 month')::date as b),
events as (select * from orders,period where event_date>=a and event_date<b and status='completed')
select jsonb_build_object(
'completed',(select count(*) from events),
'sales',(select coalesce(round(sum(total_price)*100),0) from events),
'cost',(select coalesce(sum(amount),0) from wm_entries e join events o on e.order_key=o.id::text where e.done),
'ledger',(select coalesce(sum(amount),0) from wm_payments,period where (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b),
'outstanding',(select coalesce(round(sum(greatest(balance_due,0))*100),0) from invoices where status not in ('paid','cancelled')),
'requests',(select count(*) from wm_requests,period where (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b),
'converted',(select count(*) from wm_requests,period where order_key is not null and (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b)
) where wm_admin()
$$;
commit;
