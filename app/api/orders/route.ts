import { NextResponse } from "next/server";
import { operator } from "@/lib/operator";

export async function POST(request: Request) {
  const supabase = await operator(request, "orders.create");
  if (!supabase)
    return NextResponse.json({ error: "Sila log masuk" }, { status: 401 });
  try {
    const body = await request.json();
    const {
      customerName,
      customerPhone,
      address1,
      address2,
      existingCustomerId,
      eventDate,
      orderDetails,
      servingType,
      status,
    } = body;
    if (
      servingType != null &&
      (typeof servingType !== "string" || servingType.length > 120)
    )
      return NextResponse.json(
        { error: "Jenis hidangan tidak sah." },
        { status: 400 },
      );

    if (!["pending", "completed", "cancelled"].includes(status || "pending"))
      return NextResponse.json(
        { error: "Sahkan slot melalui operasi majlis." },
        { status: 400 },
      );
    if (!customerName || !customerPhone) {
      return NextResponse.json(
        { error: "Nama dan No. Telefon pelanggan wajib diisi." },
        { status: 400 },
      );
    }

    let customerIdToUse = existingCustomerId;

    // 1. Jika pelanggan belum wujud, simpan rekod baharu dalam jadual `customers`
    if (!customerIdToUse) {
      const { data: newCust, error: custErr } = await supabase
        .from("customers")
        .insert([
          {
            customer_name: customerName.trim(),
            customer_phone: customerPhone.trim(),
            address1: address1?.trim() || null,
            address2: address2?.trim() || null,
          },
        ])
        .select()
        .single();

      if (custErr) throw custErr;
      customerIdToUse = newCust.id;
    } else {
      // Kemaskini maklumat pelanggan sedia ada
      await supabase
        .from("customers")
        .update({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          address1: address1?.trim() || null,
          address2: address2?.trim() || null,
        })
        .eq("id", customerIdToUse);
    }

    // 2. Simpan rekod tempahan dalam jadual `orders`
    const { data: createdOrder, error: orderErr } = await supabase
      .from("orders")
      .insert([
        {
          customer_id: customerIdToUse,
          event_date: eventDate || null,
          serving_type: servingType?.trim() || null,
          order_details: orderDetails?.trim() || null,
          status: status || "pending",
        },
      ])
      .select()
      .single();

    if (orderErr) throw orderErr;

    // Booking notifications are dispatched by the database according to owner preferences.

    return NextResponse.json({
      success: true,
      data: createdOrder,
    });
  } catch (caught) {
    const err = caught instanceof Error ? caught : new Error("Ralat sistem");
    console.error("Ralat dalam API Orders POST:", err);
    return NextResponse.json(
      { error: err.message || "Gagal memproses tempahan." },
      { status: 500 },
    );
  }
}
