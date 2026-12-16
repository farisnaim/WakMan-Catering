"use client";

import { useEffectEvent, useEffect, useState, use } from "react";
import { documentEvent } from "@/lib/documentEvent";
import DocumentView from "@/components/DocumentView";
import { supabase } from "@/lib/supabase";

interface CustomerData {
  customer_name: string;
  customer_phone: string;
  address1: string | null;
  address2: string | null;
}

interface QuotationItem {
  id?: string | number;
  item_name?: string;
  qty?: number;
  quantity?: number;
  unit_price?: number;
  price?: number;
}

interface PublicQuotationData {
  serving_type?: string;
  id: number;
  customer_id: number;
  event_date: string | null;
  time?: string;
  venue?: string;
  order_number?: string;
  order_details: string | null;
  status: string;
  total_price: number | null;
  created_at: string;
  quotation_data?: {
    items?: QuotationItem[];
    notes?: string;
    expiry?: string;
    serving_type?: string;
    delivery_fee?: number;
    total_price?: number;
  } | null;
  customers: CustomerData | null;
}

export default function PublicQuotationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const orderId = resolvedParams.id;

  const [quotation, setQuotation] = useState<PublicQuotationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function fetchPublicQuotation() {
    setLoading(true);
    setErrorMessage(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Pengesahan diperlukan");
      // 1. Ambil data order berasaskan ID
      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (orderError || !orderData) throw orderError;

      // 2. Ambil data pelanggan secara berasingan
      let customerData: CustomerData | null = null;
      if (orderData.customer_id) {
        const { data: custData } = await supabase
          .from("customers")
          .select("customer_name, customer_phone, address1, address2")
          .eq("id", orderData.customer_id)
          .single();

        if (custData) {
          customerData = custData as CustomerData;
        }
      }

      setQuotation({
        ...orderData,
        ...(await documentEvent(orderData.id, orderData.order_details)),
        customers: customerData,
      } as PublicQuotationData);
    } catch (caught) {
      const err = caught instanceof Error ? caught : new Error("Ralat sistem");
      console.error("Ralat carian sebut harga:", err?.message || err);
      setErrorMessage(
        "Sebut harga tidak dijumpai atau pautan ini tidak lagi sah.",
      );
    } finally {
      setLoading(false);
    }
  }

  const loadCurrent = useEffectEvent(fetchPublicQuotation);
  useEffect(() => {
    if (orderId) {
      void Promise.resolve().then(() => loadCurrent());
    }
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-xs text-slate-400 space-y-3">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p>Sedang memuatkan sebut harga...</p>
      </div>
    );
  }

  if (errorMessage || !quotation) {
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

  const customer = quotation.customers,
    q = quotation.quotation_data;
  const total = Number(q?.total_price ?? quotation.total_price ?? 0);
  return (
    <DocumentView
      doc={{
        kind: "quote",
        number:
          quotation.order_number ||
          "ORD-" + String(quotation.id).padStart(4, "0"),
        name: customer?.customer_name,
        phone: customer?.customer_phone,
        address: [customer?.address1, customer?.address2]
          .filter(Boolean)
          .join(", "),
        day: quotation.created_at,
        event: quotation.event_date,
        time: quotation.time,
        venue: quotation.venue,
        expiry: q?.expiry,
        servingType: q?.serving_type ?? quotation.serving_type,
        delivery: q?.delivery_fee ?? 0,
        notes: q?.notes,
        status: quotation.status,
        items: q?.items?.length
          ? q.items
          : [
              {
                name: quotation.order_details || "Perkhidmatan katering",
                total:
                  (Math.round(total * 100) -
                    Math.round((q?.delivery_fee ?? 0) * 100)) /
                  100,
              },
            ],
        total,
      }}
    />
  );
}
