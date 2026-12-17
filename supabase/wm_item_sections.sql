begin;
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
 'servingType',coalesce(o.quotation_data->>'serving_type',o.serving_type),'delivery',coalesce(o.quotation_data->'delivery_fee','0'::jsonb),
 'total',coalesce(o.quotation_data->>'total_price',o.total_price::text),'expiry',o.quotation_data->>'expiry'),
 o.quotation_data->'items' into payload,lines from public.orders o
 where o.id::text=l.doc and o.customer_id::text=l.customer_key and o.quotation_data is not null;
 elsif l.kind='invoice' then
 select jsonb_build_object('number',i.invoice_number,'day',i.invoice_date,'servingType',i.serving_type,'event',to_jsonb(i)->>'event_date','due',i.due_date,'delivery',i.delivery_fee,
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
 'mode',row->>'mode',
 'members',(select jsonb_agg(jsonb_build_object('item_name',m->>'item_name','qty',m->>'qty','unit_price',m->>'unit_price') order by idx)
 from jsonb_array_elements(case when jsonb_typeof(row->'members')='array' and row->>'mode' in ('item','group','pax') then row->'members' else '[]'::jsonb end) with ordinality members(m,idx)),
 'qty',coalesce(row->>'qty',row->>'quantity'),'price',coalesce(row->>'unit_price',row->>'price'),'total',coalesce(row->>'total_price',row->>'amount'))),'[]'::jsonb)
 from jsonb_array_elements(case when jsonb_typeof(lines)='array' then lines else '[]'::jsonb end) row));
end $$;
notify pgrst,'reload schema';
commit;
