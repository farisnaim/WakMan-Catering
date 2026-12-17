"use client";
import InvoiceActions from "@/components/admin/InvoiceActions";
import EditInvoice from "@/components/admin/EditInvoice";
import { siteOrigin } from "@/lib/site";

import { useAccess } from "@/components/admin/Access";
import ShareDocument from "@/components/admin/ShareDocument";
import Payments from "@/components/admin/Payments";

import { useState, useEffect } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

interface Customer {
  customer_name: string;
  customer_phone: string;
}

interface InvoiceData {
  serving_type: string | null;
  delivery_fee: number | null;
  deposit_paid: number | null;
  id: number;
  slug?: string;
  order_id: number | null;
  customer_id: number;
  invoice_number: string;
  po_number?: string | null;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: number;
  balance_due?: number | null;
  status: string;
  created_at: string;
  customers: Customer | null;
}

export default function InvoicesPage() {
  const { can } = useAccess();
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<InvoiceData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceData[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // State untuk Modal Tukar Status
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceData | null>(
    null,
  );
  const [isStatusModalOpen, setIsStatusModalOpen] = useState<boolean>(false);

  async function fetchInvoices() {
    setLoading(true);
    try {
      const { data: invoiceData, error: invoiceError } = await supabase
        .from("invoices")
        .select("*")
        .order("created_at", { ascending: false });

      if (invoiceError) {
        console.error("Ralat memuatkan invois:", invoiceError.message);
        setInvoices([]);
        return;
      }

      if (invoiceData && invoiceData.length > 0) {
        const customerIds = Array.from(
          new Set(
            invoiceData
              .map((inv) => inv.customer_id)
              .filter((id) => id !== null && id !== undefined),
          ),
        );

        const customerMap: Record<number, Customer> = {};

        if (customerIds.length > 0) {
          const { data: customerData, error: customerError } = await supabase
            .from("customers")
            .select("*")
            .in("id", customerIds);

          if (!customerError && customerData) {
            customerData.forEach((cust) => {
              customerMap[cust.id] = {
                customer_name: cust.customer_name || "Pelanggan",
                customer_phone: cust.customer_phone || "",
              };
            });
          }
        }

        const formattedInvoices: InvoiceData[] = invoiceData.map((inv) => ({
          ...inv,
          customers: inv.customer_id
            ? customerMap[inv.customer_id] || null
            : null,
        }));

        setInvoices(formattedInvoices);
      } else {
        setInvoices([]);
      }
    } catch (caught) {
      const err = caught instanceof Error ? caught : new Error("Ralat sistem");
      console.error("Ralat sistem:", err.message || err);
    } finally {
      setLoading(false);
    }
  }

  const formatRM = (val: number) => {
    return new Intl.NumberFormat("ms-MY", {
      style: "currency",
      currency: "MYR",
    }).format(val || 0);
  };

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case "paid":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "partial":
      case "partially_paid":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "unpaid":
      case "pending":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "overdue":
      case "cancelled":
        return "bg-rose-50 text-rose-700 border-rose-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  // Pengiraan Baki Mengikut Status
  const getDisplayBalanceDue = (inv: InvoiceData): number => {
    const status = (inv.status || "unpaid").toLowerCase();
    if (status === "paid" || status === "cancelled") return 0;

    if (inv.balance_due !== null && inv.balance_due !== undefined) {
      return Number(inv.balance_due);
    }
    return Number(inv.total_amount) || 0;
  };

  // Fungsi Hantar Whatsapp
  const invoiceMessage = (inv: InvoiceData, invoiceUrl: string) => {
    const origin = siteOrigin;
    const qrUrl = `${origin}/qr-duitnow-template.png`;

    const amountToPay = getDisplayBalanceDue(inv);

    const message = `Assalamualaikum dan Salam Sejahtera \nTuan/Puan *${inv.customers?.customer_name || "Pelanggan"}*,\n\nInvois anda *#${
      inv.invoice_number || inv.id
    }* telah diterbitkan.\n\n*JUMLAH YANG PERLU DIBAYAR:* ${formatRM(
      Number(amountToPay),
    )}\n\nUntuk melihat invois secara penuh, Tuan/Puan boleh rujuk pautan di bawah:\n\n📄 *Lihat Invois Penuh:* ${invoiceUrl}\n\n📱 *Paparan QR DuitNow:* ${qrUrl}\n\nSila buat bayaran sebelum tarikh yang ditetapkan. Terima kasih!
    
_*WakMan, sedap bagitahu kawan, tak sedap bagitahu kami.🤙*_
    
*Ingat Catering, Ingat WakMan Catering*`;

    return message;
  };

  const filteredInvoices = invoices.filter((inv) => {
    const custName = inv.customers?.customer_name || "";
    const custPhone = inv.customers?.customer_phone || "";
    const invNum = inv.invoice_number || "";
    const poNum = inv.po_number || "";

    const matchesSearch =
      invNum.toLowerCase().includes(search.toLowerCase()) ||
      poNum.toLowerCase().includes(search.toLowerCase()) ||
      custName.toLowerCase().includes(search.toLowerCase()) ||
      custPhone.includes(search);

    const matchesStatus =
      statusFilter === "all" ||
      inv.status?.toLowerCase() === statusFilter.toLowerCase();

    return matchesSearch && matchesStatus;
  });

  useEffect(() => {
    void Promise.resolve().then(fetchInvoices);
  }, []);

  return (
    <div className="p-6 space-y-6">
      {message && (
        <p
          role="status"
          className="bg-emerald-50 rounded-xl p-3 text-emerald-800 text-sm"
        >
          {message}
        </p>
      )}
      {/* Header Utama */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Senarai Invois</h1>
          <p className="text-xs text-slate-500">
            Pengurusan penerbitan invois, rekod bayaran, dan penjejakan
            tunggakan.
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {can("invoices.create") && (
            <Link
              href="/invoices/new"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition shrink-0"
            >
              + Invois Baharu
            </Link>
          )}
        </div>
      </div>

      {/* Bahagian Filter & Carian */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row gap-3 justify-between items-center">
        <input
          type="text"
          placeholder="Cari no. invois, nama pelanggan, atau phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-4 py-2 border border-slate-200 rounded-xl text-xs w-full sm:w-80 focus:outline-none focus:border-blue-600 bg-slate-50/50"
        />

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <label className="text-xs font-bold text-slate-500 shrink-0">
            Status Bayaran:
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-xl text-xs bg-slate-50/50 focus:outline-none focus:border-blue-600 w-full sm:w-auto font-medium"
          >
            <option value="all">Semua Status</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Dibatalkan</option>
          </select>
        </div>
      </div>

      {/* Jadual Senarai Invois */}
      {loading ? (
        <div className="text-center py-12 text-xs text-slate-400 animate-pulse">
          Sedang memuatkan data invois...
        </div>
      ) : filteredInvoices.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-slate-100 text-xs text-slate-400">
          Tiada rekod invois dijumpai.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="wm-document overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="p-4">No. Invois</th>
                  <th className="p-4">No. PO</th>
                  <th className="p-4">Pelanggan</th>
                  <th className="p-4">Tarikh Invois</th>
                  <th className="p-4 text-right">Jumlah (RM)</th>
                  <th className="p-4 text-right">Baki (RM)</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-center">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredInvoices.map((inv) => {
                  const balanceDue = getDisplayBalanceDue(inv);
                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-slate-50/50 transition"
                    >
                      <td
                        data-label="No. Invois"
                        className="p-4 font-mono font-bold text-blue-600"
                      >
                        {inv.invoice_number || `#INV-${inv.id}`}
                      </td>
                      <td
                        data-label="No. PO"
                        className="p-4 font-mono text-slate-600"
                      >
                        {inv.po_number || "-"}
                      </td>
                      <td data-label="Pelanggan" className="p-4">
                        <p className="font-bold text-slate-900">
                          {inv.customers?.customer_name ||
                            "Pelanggan yang Dikasihi"}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {inv.customers?.customer_phone || "-"}
                        </p>
                      </td>
                      <td
                        data-label="Tarikh Invois"
                        className="p-4 font-mono text-slate-600"
                      >
                        {inv.invoice_date || "-"}
                      </td>
                      <td
                        data-label="Jumlah (RM)"
                        className="p-4 text-right font-mono font-bold text-slate-900"
                      >
                        {formatRM(Number(inv.total_amount))}
                      </td>
                      <td
                        data-label="Baki (RM)"
                        className={`p-4 text-right font-mono font-bold ${
                          balanceDue > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {formatRM(balanceDue)}
                      </td>
                      <td data-label="Status" className="p-4 text-center">
                        <span
                          className={`px-2.5 py-1 border rounded-full text-[10px] font-bold uppercase ${getStatusBadge(
                            inv.status,
                          )}`}
                        >
                          {inv.status === "cancelled"
                            ? "Dibatalkan"
                            : inv.status || "unpaid"}
                        </span>
                      </td>

                      <td data-label="Tindakan" className="p-4">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <Link
                            href={`/inv/${inv.slug || inv.id}`}
                            target="_blank"
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition"
                            title="Lihat Invois Penuh"
                          >
                            👁️ Lihat
                          </Link>

                          {can("invoices.edit") &&
                            ["paid", "partial", "unpaid"].includes(
                              inv.status,
                            ) && (
                              <button
                                onClick={() => setEditing(inv)}
                                className="rounded-lg bg-blue-700 px-3 py-1.5 font-bold text-xs text-white hover:bg-blue-800"
                              >
                                Edit invois
                              </button>
                            )}
                          {inv.status !== "cancelled" && (
                            <>
                              <ShareDocument
                                kind="invoice"
                                id={String(inv.id)}
                                phone={inv.customers?.customer_phone}
                                message={(url) => invoiceMessage(inv, url)}
                              />
                              <ShareDocument
                                kind="receipt"
                                id={String(inv.id)}
                                phone={inv.customers?.customer_phone}
                              />

                              <button
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setIsStatusModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] border border-blue-200 rounded-lg transition cursor-pointer"
                                title="Kemaskini Status Bayaran"
                              >
                                Bayaran
                              </button>
                            </>
                          )}
                          <InvoiceActions
                            invoice={inv}
                            done={(msg) => {
                              setMessage(msg);
                              void fetchInvoices();
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Kemaskini Status */}
      {editing && (
        <EditInvoice
          invoice={editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            void fetchInvoices();
          }}
        />
      )}
      {isStatusModalOpen && selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white max-h-[90dvh] overflow-auto rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl border border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Rekod bayaran invois #
              {selectedInvoice.invoice_number || selectedInvoice.id}
            </h3>
            <Payments
              invoice={String(selectedInvoice.id)}
              refresh={() => {
                setIsStatusModalOpen(false);
                setSelectedInvoice(null);
                void fetchInvoices();
              }}
            />

            <button
              onClick={() => {
                setIsStatusModalOpen(false);
                setSelectedInvoice(null);
              }}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs rounded-xl transition cursor-pointer mt-2"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
