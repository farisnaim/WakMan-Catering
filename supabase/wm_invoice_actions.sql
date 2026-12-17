-- Apply after wm_staff.sql and wm_invoice_edit.sql, before publishing the UI.
begin;
create or replace function public.wm_invoice_action(
  k text, action_ text, reason_ text, expected_number text,
  expected_status text, expected_total numeric, confirmation text default null
) returns void language plpgsql security definer set search_path='' as $$
declare
  i public.invoices%rowtype;
  number_ text;
  reason text := trim(reason_);
begin
  if (public.wm_can('invoices.view') and case action_
      when 'delete' then public.wm_admin()
      when 'archive' then public.wm_can('invoices.archive')
      when 'cancel' then public.wm_can('invoices.edit')
      else false end) is not true then raise exception 'forbidden'; end if;
  if coalesce(length(reason),0) not between 3 and 500 then raise exception 'invalid reason'; end if;
  select * into i from public.invoices where id::text=k for update;
  if not found or public.wm_live('invoices',k) is not true then raise exception 'stale invoice'; end if;
  number_ := coalesce(nullif(i.invoice_number,''),'#INV-'||k);
  if number_ is distinct from expected_number or i.status is distinct from expected_status
     or i.total_amount is distinct from expected_total then raise exception 'stale invoice'; end if;

  if action_='archive' then
    perform public.wm_archive('invoices',k,reason,false);
    return;
  end if;
  if action_='delete' and (nullif(trim(i.invoice_number),'') is null
      or confirmation is distinct from i.invoice_number) then raise exception 'confirm number'; end if;
  if action_='cancel' and i.status='cancelled' then raise exception 'stale invoice'; end if;

  if i.status is null or i.status not in ('unpaid','pending','overdue','cancelled')
     or coalesce(i.deposit_paid,0)<>0
     or i.total_amount is null
     or coalesce(i.balance_due,i.total_amount)<>i.total_amount
     or (action_='delete' and exists(select from public.wm_payments where invoice_key=k))
     or coalesce((select sum(amount) from public.wm_payments where invoice_key=k),0)<>0
  then raise exception 'payment protected'; end if;

  delete from public.wm_links where doc=k and kind in ('invoice','receipt');
  if action_='cancel' then
    update public.invoices set status='cancelled' where id=i.id;
  else
    delete from public.invoices where id=i.id;
  end if;
  if not found then raise exception 'stale invoice'; end if;
  perform wm_private.log(action_,'invoices',k,jsonb_build_object('reason',reason,'invoice_number',number_,'total_amount',i.total_amount));
end $$;
revoke all on function public.wm_invoice_action(text,text,text,text,text,numeric,text) from public,anon;
grant execute on function public.wm_invoice_action(text,text,text,text,text,numeric,text) to authenticated;
notify pgrst,'reload schema';
commit;
