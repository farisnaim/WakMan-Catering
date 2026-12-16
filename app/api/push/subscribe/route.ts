import { NextResponse } from "next/server";
import { operator } from "@/lib/operator";

export async function POST(request: Request) {
  const supabase = await operator(request, "owner");
  if (!supabase)
    return NextResponse.json({ error: "Sila log masuk" }, { status: 401 });
  try {
    const subscription = await request.json();

    if (!subscription || !subscription.endpoint) {
      return NextResponse.json(
        { error: "Invalid subscription" },
        { status: 400 },
      );
    }

    // Simpan atau kemaskini peranti di Supabase
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      { onConflict: "endpoint" },
    );

    if (error) throw error;

    return NextResponse.json({
      success: true,
      message: "Peranti berjaya didaftarkan untuk Push Notification!",
    });
  } catch (caught) {
    const err = caught instanceof Error ? caught : new Error("Ralat sistem");
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
