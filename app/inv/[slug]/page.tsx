"use client";

import { useEffectEvent, useEffect, useState, use } from "react";

import { documentEvent } from "@/lib/documentEvent";
import Receipts from "@/components/Receipts";
import { supabase } from "@/lib/supabase";

interface CustomerData {
  customer_name: string;
  customer_phone: string;
  address1: string | null;
  address2: string | null;
}

interface InvoiceItem {
  id?: number | string;
  item_name?: string;
  name?: string;
  description?: string | null;
  quantity?: number;
  qty?: number;
  unit_price?: number;
  price?: number;
  total_price?: number;
  amount?: number;
}

interface PublicInvoiceData {
  id: number;
  invoice_number: string;
  po_number?: string | null;
  slug: string | null;
  time?: string;
  venue?: string;
  event_date?: string | null;
  delivery_fee?: number;
  serving_type?: string;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: number;
  deposit_paid: number;
  balance_due?: number;
  balanced_due?: number;
  status: string;
  notes: string | null;
  items_data: InvoiceItem[] | null;
  customer_id?: number | null;
  customers: CustomerData | null;
}

export default function PublicInvoicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const resolvedParams = use(params);
  const slugParam = resolvedParams.slug;

  const [invoice, setInvoice] = useState<PublicInvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function fetchPublicInvoice() {
    setLoading(true);
    setErrorMessage(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Pengesahan diperlukan");
      let query = supabase.from("invoices").select("*");

      const isNumeric = /^\d+$/.test(slugParam);
      if (isNumeric) {
        query = query.or(
          `id.eq.${slugParam},invoice_number.eq.${slugParam},slug.eq.${slugParam}`,
        );
      } else {
        query = query.or(`slug.eq.${slugParam},invoice_number.eq.${slugParam}`);
      }

      const { data: invData, error: invError } = await query.single();
      if (invError || !invData) throw invError;

      let customerData: CustomerData | null = null;
      if (invData.customer_id) {
        const { data: custData } = await supabase
          .from("customers")
          .select("customer_name, customer_phone, address1, address2")
          .eq("id", invData.customer_id)
          .single();

        if (custData) {
          customerData = custData as CustomerData;
        }
      }

      const { data: order } = invData.order_id
        ? await supabase
            .from("orders")
            .select("order_details,event_date")
            .eq("id", invData.order_id)
            .eq("customer_id", invData.customer_id)
            .maybeSingle()
        : { data: null };
      const eventInfo = order
        ? await documentEvent(invData.order_id, order.order_details)
        : {};
      setInvoice({
        ...invData,
        ...eventInfo,
        event_date: invData.event_date ?? order?.event_date,
        customers: customerData,
      } as PublicInvoiceData);
    } catch (caught) {
      const err = caught instanceof Error ? caught : new Error("Ralat sistem");
      console.error(
        "Ralat carian invois awam:",
        err?.message || JSON.stringify(err),
      );
      setErrorMessage("Invois tidak dijumpai atau pautan ini tidak lagi sah.");
    } finally {
      setLoading(false);
    }
  }

  const loadCurrent = useEffectEvent(fetchPublicInvoice);
  useEffect(() => {
    if (slugParam) {
      void Promise.resolve().then(() => loadCurrent());
    }
  }, [slugParam]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-xs text-slate-400 space-y-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p>Sedang memuatkan paparan invois...</p>
      </div>
    );
  }

  if (errorMessage || !invoice) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 max-w-md w-full text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto font-bold text-lg">
            !
          </div>
          <h1 className="text-base font-bold text-slate-900">
            Dokumen Tidak Dijumpai
          </h1>
          <p className="text-xs text-slate-500">{errorMessage}</p>
          <a className="wm-action" href="/portal-pelanggan">
            Sahkan e-mel dahulu, kemudian buka semula pautan ini
          </a>
        </div>
      </div>
    );
  }

  const totalAmount = Number(invoice.total_amount) || 0;
  const paidAmount = Number(invoice.deposit_paid) || 0;
  const balanceDue = Number(
    invoice.balance_due ?? invoice.balanced_due ?? totalAmount - paidAmount,
  );

  const customer = invoice.customers;
  return (
    <Receipts
      key={invoice.id}
      invoice={String(invoice.id)}
      doc={{
        kind: "invoice",
        number: invoice.invoice_number,
        name: customer?.customer_name,
        phone: customer?.customer_phone,
        address: [customer?.address1, customer?.address2]
          .filter(Boolean)
          .join(", "),
        day: invoice.invoice_date,
        event: invoice.event_date,
        time: invoice.time,
        venue: invoice.venue,
        po: invoice.po_number,
        due: invoice.due_date,
        delivery: invoice.delivery_fee,
        servingType: invoice.serving_type,
        status: invoice.status,
        items: Array.isArray(invoice.items_data) ? invoice.items_data : [],
        total: totalAmount,
        paid: paidAmount,
        balance: balanceDue,
        notes: invoice.notes,
      }}
    />
  );
}
