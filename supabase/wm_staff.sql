-- Apply after wm_upgrade.sql. Private tables are reachable only through checked routines.
begin;
do $$ begin
if exists(select from pg_available_extensions where name='pg_net') then create extension if not exists pg_net with schema extensions;end if;
end $$;
create schema if not exists wm_private;
revoke all on schema wm_private from public,anon,authenticated;
create table if not exists wm_private.staff(
 email text primary key, name text not null, phone text not null default '', uid uuid unique,
 state text not null check(state in ('pending','active','disabled')), expires timestamptz,
 rights text[] not null default '{}', changed timestamptz default now());
create table if not exists wm_private.events(
 id bigint generated always as identity primary key, at timestamptz default now(), actor uuid,
 who text, event text, subject text, item text, detail jsonb, dashboard boolean default false);
create table if not exists wm_private.archive(
 entity text, item text, reason text, actor uuid, at timestamptz default now(), primary key(entity,item));
create table if not exists wm_private.preferences(event text primary key, channels text[] not null);
create table if not exists wm_private.delivery(
 id uuid primary key default gen_random_uuid(), event_id bigint, channel text, state text default 'pending', created timestamptz default now());
insert into wm_private.preferences values
('invite','{dashboard,telegram}'),('permissions','{dashboard,telegram}'),('disabled','{dashboard,telegram}'),
('activated','{dashboard}'),('booking','{dashboard,telegram}'),('payment','{dashboard,telegram}'),
('refund','{dashboard,telegram,email}'),('archive','{dashboard,telegram}'),('restore','{dashboard}'),
('login','{}'),('logout','{}'),('failed_login','{dashboard}'),('change','{}')
on conflict do nothing;

create or replace function public.wm_admin() returns boolean language sql stable security definer set search_path='' as $$
select exists(select from auth.users where id=auth.uid() and raw_app_meta_data->>'wm_role'='owner'
and (banned_until is null or banned_until<now()))
$$;
create or replace function public.wm_can(permission text) returns boolean language sql stable security definer set search_path='' as $$
select public.wm_admin() or exists(select from wm_private.staff s join auth.users u on u.id=s.uid
where s.uid=auth.uid() and lower(u.email)=s.email and u.email_confirmed_at is not null
and (u.banned_until is null or u.banned_until<now()) and s.state='active'
and (permission='staff' or permission=any(s.rights))
and exists(select from auth.sessions a where a.user_id=u.id and a.id::text=current_setting('request.jwt.claims',true)::jsonb->>'session_id'))
$$;

create or replace function wm_private.log(action text, tab text, k text, info jsonb default '{}', person uuid default auth.uid())
returns void language plpgsql security definer set search_path='' as $$
declare channels_ text[]; eid bigint; dest text; ticket uuid;
begin
select channels into channels_ from wm_private.preferences where event=action;
insert into wm_private.events(actor,who,event,subject,item,detail,dashboard)
values(person,(select email from auth.users where id=person),action,tab,k,info,coalesce('dashboard'=any(channels_),false)) returning id into eid;
foreach dest in array coalesce(channels_,'{}') loop
 if dest in ('email','telegram') then
 insert into wm_private.delivery(event_id,channel) values(eid,dest) returning id into ticket;
 if to_regnamespace('net') is not null then
 begin
 perform net.http_post(url:='https://wakmancatering.vercel.app/api/staff-alert',body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=15000);
 exception when others then update wm_private.delivery set state='failed' where id=ticket; end;
 end if;
 end if;
end loop;
end $$;

-- A high-entropy one-use capability authorises one predefined alert, never a recipient or message supplied by the caller.
create or replace function public.wm_delivery(ticket uuid, result text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare d wm_private.delivery;
begin
if result in ('sent','failed') then
 update wm_private.delivery set state=result where id=ticket and state='sending';return null;
end if;
update wm_private.delivery set state='sending' where id=ticket and state='pending' and created>now()-interval '10 minutes' returning * into d;
return (select jsonb_build_object('event',event,'channel',d.channel,'at',at,'id',id) from wm_private.events where id=d.event_id);
end $$;
grant execute on function public.wm_delivery(uuid,text) to anon,authenticated;

create or replace function public.wm_identity(accept_invite boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare u auth.users; s wm_private.staff;
begin
select * into u from auth.users where id=auth.uid() and email_confirmed_at is not null and (banned_until is null or banned_until<now());
if not found then return null;end if;
if public.wm_admin() then return jsonb_build_object('role','owner','email',u.email,'name','Super Admin','rights','[]'::jsonb);end if;
select * into s from wm_private.staff where email=lower(u.email) for update;
if not found or s.state='disabled' or (s.uid is not null and s.uid<>u.id) then return null;end if;
if s.state='pending' then
 if not exists(select from auth.sessions a where a.user_id=u.id and a.id::text=current_setting('request.jwt.claims',true)::jsonb->>'session_id') then return null;end if;
 if s.expires<=now() then return null;end if;
 if not accept_invite or coalesce(u.encrypted_password,'')='' then return jsonb_build_object('role','pending','email',u.email);end if;
 update wm_private.staff set uid=u.id,state='active',changed=now() where email=s.email;
 perform wm_private.log('activated','staff',s.email);
end if;
if not public.wm_can('staff') then return null;end if;
return jsonb_build_object('role','admin','email',u.email,'name',s.name,'phone',s.phone,'rights',s.rights);
end $$;

create or replace function public.wm_manage(op text, args jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare addr text:=lower(trim(args->>'email')); member wm_private.staff; perms text[]; evt text:=args->>'event'; ch text[]; page int:=greatest(0,coalesce((args->>'page')::int,0));
begin
if not public.wm_admin() then raise exception 'owner only';end if;
if op='list' then return coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('last',u.last_sign_in_at) order by s.name) from wm_private.staff s left join auth.users u on u.id=s.uid),'[]');end if;
if op='preferences' then return (select jsonb_object_agg(event,channels) from wm_private.preferences);end if;
if op='alerts' or op='logs' then return coalesce((select jsonb_agg(x order by x.id desc) from
(select e.*,(select jsonb_object_agg(channel,state) from wm_private.delivery where event_id=e.id) delivery from wm_private.events e
where (op='logs' or dashboard) and (coalesce(evt,'')='' or event=evt) order by id desc limit 40 offset page*40) x),'[]');end if;
if op='archived' then return coalesce((select jsonb_agg(a order by at desc) from wm_private.archive a),'[]');end if;
if op='preferences.save' then
 ch:=array(select jsonb_array_elements_text(args->'channels'));
 if not ch<@array['dashboard','telegram','email'] then raise exception 'invalid channel';end if;
 update wm_private.preferences set channels=ch where event=evt;
 if not found then raise exception 'invalid event';end if;
 perform wm_private.log('change','preferences',evt,args);return 'true';
end if;
if addr is null or addr !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(addr)>254 or exists(select from auth.users where lower(email)=addr and raw_app_meta_data->>'wm_role'='owner') then raise exception 'invalid account';end if;
select * into member from wm_private.staff where email=addr for update;
if op='disable' then
 update wm_private.staff set state='disabled',changed=now() where email=addr;
 if not found then raise exception 'missing';end if;
 if member.uid is not null then delete from auth.sessions where user_id=member.uid; end if;
 perform wm_private.log('disabled','staff',addr);
elsif op='resend' then
 update wm_private.staff set state='pending',expires=now()+interval '24 hours',changed=now() where email=addr and state<>'active';
 if not found then raise exception 'invalid state'; end if;
 perform wm_private.log('invite','staff',addr);
elsif op in ('invite','edit') then
 perms:=array(select distinct jsonb_array_elements_text(args->'rights'));
 if coalesce(trim(args->>'name'),'')='' or exists(select from unnest(perms) p where p is null or p !~ '^((dashboard|customers|orders|quotes|invoices|payments|crew|calendar|board|menu|reviews|notifications)[.](view|create|edit|archive)|finance[.](sales|cost|profit|export|refund))$') then raise exception 'invalid permission';end if;
 if op='invite' then
 insert into wm_private.staff(email,name,phone,state,expires,rights) values(addr,left(args->>'name',90),left(coalesce(args->>'phone',''),40),'pending',now()+interval '24 hours',perms);
 else
 update wm_private.staff set name=left(args->>'name',90),phone=left(coalesce(args->>'phone',''),40),rights=perms,changed=now() where email=addr;
 if not found then raise exception 'missing';end if;
 end if;
 perform wm_private.log(case when op='invite' then 'invite' else 'permissions' end,'staff',addr,jsonb_build_object('before',member.rights,'after',perms));
else raise exception 'unknown operation';end if;
return 'true';
end $$;

create or replace function public.wm_live(entity_ text,item_ text) returns boolean language sql stable security definer set search_path='' as $$
select not exists(select from wm_private.archive where entity=entity_ and item=item_)
$$;
create or replace function wm_private.module(t text) returns text language sql immutable as $$
select case t when 'menu_packages' then 'menu' when 'testimonials' then 'reviews' when 'waiter_applications' then 'crew'
when 'wm_payments' then 'payments' when 'wm_requests' then 'orders' when 'wm_versions' then 'quotes'
when 'wm_capacity' then 'orders' when 'wm_resources' then 'orders' when 'wm_allocations' then 'orders'
when 'wm_reservations' then 'orders' when 'wm_entries' then 'orders' when 'wm_shifts' then 'crew'
when 'order_items' then 'orders' when 'push_subscriptions' then 'notifications' when 'waiter_page_settings' then 'crew' else t end
$$;
create or replace function public.wm_archive(entity_ text,item_ text,reason_ text,restore_ boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare matched boolean; col text:=case when entity_='wm_payments' then 'reference' else 'id' end;
begin
if entity_ is null or entity_ not in ('customers','orders','invoices','wm_payments','menu_packages','notifications','testimonials','waiter_applications')
or coalesce(length(trim(reason_)),0)<3 or length(reason_)>500 then raise exception 'invalid archive';end if;
if restore_ then
 if not public.wm_admin() then raise exception 'owner only';end if;
 delete from wm_private.archive where entity=entity_ and item=item_;
 if not found then raise exception 'missing';end if;
else
 if not public.wm_can(wm_private.module(entity_)||'.archive') or not public.wm_can(wm_private.module(entity_)||'.view') then raise exception 'forbidden';end if;
 execute format('select true from public.%I where %I::text=$1 for update',entity_,col) into matched using item_;
 if matched is not true then raise exception 'missing';end if;
 insert into wm_private.archive values(entity_,item_,trim(reason_),auth.uid(),now());
 delete from public.wm_links where (entity_='customers' and customer_key=item_) or (entity_='orders' and kind='quote' and doc=item_) or (entity_='invoices' and kind in ('invoice','receipt') and doc=item_);
end if;
perform wm_private.log(case when restore_ then 'restore' else 'archive' end,entity_,item_,jsonb_build_object('reason',reason_));
end $$;

create or replace function wm_private.audit() returns trigger language plpgsql security definer set search_path='' as $$
declare j jsonb:=to_jsonb(new); prev jsonb:=to_jsonb(old); kind text:='change'; changes jsonb;
begin
if tg_table_name='orders' and tg_op='INSERT' then kind:='booking'; end if;
if tg_table_name='wm_payments' then kind:=case when (j->>'amount')::bigint<0 then 'refund' else 'payment' end;end if;
select jsonb_object_agg(key,jsonb_build_array(prev->key,value)) into changes from jsonb_each(j)
where key in ('status','total_price','total_amount','balance_due','amount','deposit_paid','day','state','event_date','is_active','is_approved','done','quantity','allowance') and value is distinct from prev->key;
perform wm_private.log(kind,tg_table_name,coalesce(j->>'id',j->>'reference',j->>'ref',j->>'order_key',j->>'resource',j->>'day'),
jsonb_build_object('action',tg_op,'values',changes,'fields',(select jsonb_agg(key) from jsonb_each(j) where value is distinct from prev->key)));
return new;
end $$;

do $$
declare t text; m text; visible text; live text; ins text; upd text; p record;
begin
foreach t in array array['customers','orders','invoices','wm_payments','menu_packages','notifications','testimonials','waiter_applications','wm_shifts','wm_resources','wm_allocations','wm_requests','wm_entries','wm_versions','wm_capacity','wm_reservations','order_items','push_subscriptions','waiter_page_settings'] loop
if to_regclass('public.'||t) is null then continue; end if;
m:=wm_private.module(t);
live:=case when t='wm_payments' then 'public.wm_live(''wm_payments'',reference::text)' when t in ('customers','orders','invoices','menu_packages','notifications','testimonials','waiter_applications') then format('public.wm_live(%L,id::text)',t) else 'true' end;
visible:=case t when 'customers' then 'id::text=public.wm_customer()' when 'orders' then 'customer_id::text=public.wm_customer()'
when 'invoices' then 'customer_id::text=public.wm_customer()' when 'menu_packages' then 'is_active' when 'testimonials' then 'is_approved' when 'waiter_page_settings' then 'true' else 'false' end;
visible:=format('(%s or (public.wm_can(%L) %s)) and %s',visible,m||'.view',case when t='wm_entries' then 'and (amount=0 or public.wm_can(''finance.cost''))' else '' end,live);
ins:=format('public.wm_can(%L)',m||'.create');
upd:=format('public.wm_can(%L) and %s',m||'.edit',live);
if t='testimonials' then ins:='is_approved=false';end if;
if t='waiter_applications' then ins:='true';end if;
if t='wm_entries' then ins:=ins||' and (amount=0 or public.wm_can(''finance.cost''))';upd:=upd||' and (amount=0 or public.wm_can(''finance.cost''))';end if;
if t='push_subscriptions' then ins:='public.wm_admin()';upd:=ins;visible:=ins;end if;
for p in select policyname from pg_policies where schemaname='public' and tablename=t and left(policyname,3)='wm_' loop
 execute format('drop policy %I on public.%I',p.policyname,t);
end loop;
execute format('create policy wm_boundary on public.%I as restrictive for select to anon,authenticated using (%s)',t,visible);
execute format('create policy wm_read on public.%I for select to anon,authenticated using (true)',t);
execute format('create policy wm_insert on public.%I as restrictive for insert to anon,authenticated with check (%s)',t,ins);
execute format('create policy wm_create on public.%I for insert to authenticated with check (true)',t);
execute format('create policy wm_update on public.%I as restrictive for update to anon,authenticated using (%s) with check (%s)',t,upd,upd);
execute format('create policy wm_edit on public.%I for update to authenticated using(true)',t);
if t in ('testimonials','waiter_applications') then execute format('create policy wm_public_new on public.%I for insert to anon with check(true)',t);end if;
execute format('revoke delete,truncate on public.%I from anon,authenticated,public',t);
execute format('create policy wm_delete on public.%I as restrictive for delete to anon,authenticated using(false)',t);
execute format('drop trigger if exists wm_audit on public.%I',t);
execute format('create trigger wm_audit after insert or update on public.%I for each row execute function wm_private.audit()',t);
end loop;
end $$;
-- Constrain previously public image writes without changing public image reads.
do $$ begin
if to_regclass('storage.objects') is not null then
drop policy if exists wm_image_insert on storage.objects;
drop policy if exists wm_image_edit on storage.objects;
drop policy if exists wm_image_remove on storage.objects;
create policy wm_image_insert on storage.objects as restrictive for insert to anon,authenticated with check(bucket_id<>'gambar-pakej' or public.wm_can('menu.create') or public.wm_can('menu.edit'));
create policy wm_image_edit on storage.objects as restrictive for update to anon,authenticated using(bucket_id<>'gambar-pakej' or public.wm_can('menu.edit')) with check(bucket_id<>'gambar-pakej' or public.wm_can('menu.edit'));
create policy wm_image_remove on storage.objects as restrictive for delete to anon,authenticated using(bucket_id<>'gambar-pakej' or public.wm_admin());
end if;
end $$;

-- Keep the existing transaction bodies, substituting scoped checks for the old all-or-nothing gate.
do $$
declare f record; src text; gate text;
begin
for f in select oid,proname from pg_proc where pronamespace='public'::regnamespace and proname in ('wm_share','wm_receipts','wm_allocate','wm_convert','wm_reserve','wm_pay','wm_enquire') loop
src:=pg_get_functiondef(f.oid);
gate:=case f.proname
 when 'wm_share' then $g$(public.wm_can(case kind_in when 'quote' then 'quotes.edit' when 'receipt' then 'payments.create' else 'invoices.edit' end) and public.wm_live(case when kind_in='quote' then 'orders' else 'invoices' end,key_in))$g$
 when 'wm_receipts' then $g$public.wm_can('payments.view')$g$
 when 'wm_convert' then $g$public.wm_can('orders.create')$g$
 when 'wm_pay' then $g$(public.wm_can('payments.create') and (sen>0 or public.wm_can('finance.refund')) and public.wm_live('invoices',k))$g$
 else $g$(public.wm_can('orders.edit') and public.wm_live('orders',k))$g$ end;
if f.proname='wm_enquire' then
src:=replace(src,'and is_active for share','and is_active and public.wm_live(''menu_packages'',id::text) for share');
else
src:=replace(replace(src,'public.wm_admin()',gate),'wm_admin()',gate);
end if;
execute src;
end loop;
end $$;

create or replace function wm_private.guard_money() returns trigger language plpgsql set search_path='' as $$
begin
if current_user='authenticated' and not public.wm_admin() then
if tg_table_name='orders' then
 if new.quotation_data is distinct from old.quotation_data and not public.wm_can(case when old.quotation_data is null then 'quotes.create' else 'quotes.edit' end) then raise exception 'quote permission';end if;
elsif tg_table_name='invoices' then
 if tg_op='UPDATE' and (new.balance_due is distinct from old.balance_due or new.status is distinct from old.status) then raise exception 'use payment ledger';end if;
end if;
if coalesce(new.deposit_paid,0)<>coalesce(old.deposit_paid,0) and (tg_op='UPDATE' or not public.wm_can('payments.create')) then raise exception 'use payment ledger';end if;
end if;return new;
end $$;
drop trigger if exists wm_money on orders;
create trigger wm_money before insert or update on orders for each row execute function wm_private.guard_money();
drop trigger if exists wm_money on invoices;
create trigger wm_money before insert or update on invoices for each row execute function wm_private.guard_money();

create or replace function public.wm_month(start_day date) returns jsonb language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
with period as (select start_day as a,(start_day+interval '1 month')::date as b),
events as (select * from orders,period where event_date>=a and event_date<b and status='completed'),
sums as (select coalesce(round(sum(total_price)*100),0) sales,(select coalesce(sum(amount),0) from wm_entries e join events o on e.order_key=o.id::text where e.done) cost from events)
select jsonb_strip_nulls(jsonb_build_object(
'completed',(select count(*) from events),
'sales',case when wm_can('finance.sales') then sales end,
'cost',case when wm_can('finance.cost') then cost end,
'profit',case when wm_can('finance.profit') then sales-cost end,
'ledger',case when wm_can('finance.sales') then (select coalesce(sum(amount),0) from wm_payments,period where (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b) end,
'outstanding',case when wm_can('finance.sales') then (select coalesce(round(sum(greatest(balance_due,0))*100),0) from invoices where status not in ('paid','cancelled')) end,
'requests',(select count(*) from wm_requests,period where (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b),
'converted',(select count(*) from wm_requests,period where order_key is not null and (created_at at time zone 'Asia/Kuala_Lumpur')::date>=a and (created_at at time zone 'Asia/Kuala_Lumpur')::date<b))) from sums where wm_can('dashboard.view')
$$;

create or replace function wm_private.sessions() returns trigger language plpgsql security definer set search_path='' as $$
declare person uuid:=coalesce(new.user_id,old.user_id);
begin
if exists(select from auth.users u where u.id=person and (u.raw_app_meta_data->>'wm_role'='owner' or exists(select from wm_private.staff s where s.email=lower(u.email)))) then
perform wm_private.log(case when tg_op='INSERT' then 'login' else 'logout' end,'session',null,'{}',person);
end if;
return null;
end $$;
drop trigger if exists wm_session_log on auth.sessions;
create trigger wm_session_log after insert or delete on auth.sessions for each row execute function wm_private.sessions();

-- Browser reports are untrusted and rate limited. No submitted string is stored.
create or replace function public.wm_login_notice(address text) returns void language plpgsql security definer set search_path='' as $$
declare person uuid;
begin
select u.id into person from auth.users u where lower(u.email)=lower(trim(address)) and (u.raw_app_meta_data->>'wm_role'='owner' or exists(select from wm_private.staff s where s.uid=u.id));
if person is null then return;end if;
perform pg_advisory_xact_lock(hashtext(person::text));
if not exists(select from wm_private.events where event='failed_login' and item=person::text and at>now()-interval '10 minutes') then
perform wm_private.log('failed_login','browser_report',person::text,'{}',null);
end if;
end $$;
grant execute on function public.wm_login_notice(text) to anon,authenticated;
create index if not exists wm_delivery_event on wm_private.delivery(event_id);
create index if not exists wm_activity_event on wm_private.events(event,id desc);
revoke all on all functions in schema wm_private from public,anon,authenticated;
grant execute on function public.wm_can(text),public.wm_identity(boolean),public.wm_manage(text,jsonb),public.wm_archive(text,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
