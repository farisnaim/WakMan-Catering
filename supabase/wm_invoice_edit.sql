begin;
create or replace function public.wm_edit_invoice(k text, serving text, fee numeric, expected jsonb, confirm_paid boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare
 i public.invoices%rowtype;
 amount numeric;
 paid numeric;
begin
 if (public.wm_can('invoices.view') and public.wm_can('invoices.edit') and public.wm_live('invoices',k)) is not true then raise exception 'forbidden'; end if;
 select * into strict i from public.invoices where id::text=k for update;
 if i.status is null or i.status not in ('paid','partial','unpaid') or i.total_amount is null
 or expected is distinct from jsonb_build_object('serving_type',i.serving_type,'delivery_fee',i.delivery_fee,'total_amount',i.total_amount,'deposit_paid',i.deposit_paid,'balance_due',i.balance_due,'status',i.status)
 then raise exception 'stale invoice'; end if;
 if fee is null or fee<0 or fee>99999999.99 or fee<>round(fee,2) or length(serving)>120 then raise exception 'invalid fields'; end if;
 if fee=coalesce(i.delivery_fee,0) then
   update public.invoices set serving_type=nullif(trim(serving),'') where id=i.id;
   return;
 end if;
 amount:=i.total_amount-coalesce(i.delivery_fee,0)+fee;
 paid:=coalesce(i.deposit_paid,0);
 if i.status='paid' and (paid<>i.total_amount or coalesce(i.balance_due,0)<>0) then
   if confirm_paid is not true or public.wm_admin() is not true or paid>i.total_amount
    or exists(select from public.wm_payments where invoice_key=k)
   then raise exception 'verify payment'; end if;
   paid:=i.total_amount;
 elsif coalesce(i.balance_due,i.total_amount-paid)<>i.total_amount-paid then raise exception 'verify payment';
 end if;
 if amount<paid or paid<0 then raise exception 'overpayment'; end if;
 update public.invoices set serving_type=nullif(trim(serving),''),delivery_fee=fee,
 total_amount=amount,deposit_paid=paid,balance_due=amount-paid,
 status=case when amount=paid then 'paid' when paid>0 then 'partial' else 'unpaid' end
 where id=i.id;
end $$;
revoke all on function public.wm_edit_invoice(text,text,numeric,jsonb,boolean) from public,anon;
grant execute on function public.wm_edit_invoice(text,text,numeric,jsonb,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
