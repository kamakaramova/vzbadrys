import { NextRequest, NextResponse } from "next/server";

import { getAuthenticatedUser } from "@/lib/loyalty";
import { getOrderPayment, ownsOrderPayment } from "@/lib/orderPayment";
import { getServerSupabase } from "@/lib/supabaseServer";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
  if (!token) return NextResponse.json({ error: "Войдите в личный кабинет повторно." }, { status: 401 });
  const db = getServerSupabase();
  if (!db) return NextResponse.json({ error: "Сервис оплаты временно недоступен." }, { status: 503 });
  const user = await getAuthenticatedUser(db, token);
  if (!user) return NextResponse.json({ error: "Войдите в личный кабинет повторно." }, { status: 401 });

  const { id } = await params;
  if (!/^VZB-\d{8}-[A-F0-9]{8}$/.test(id)) return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });
  const { data: order, error } = await db.from("payment_orders")
    .select("user_id,customer,delivery,status,paid_at,created_at,ozon_order_id,ozon_pay_link")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Не удалось проверить заказ. Попробуйте ещё раз." }, { status: 500 });
  if (!order || !ownsOrderPayment(order, user)) {
    return NextResponse.json({ error: "Заказ не найден." }, { status: 404 });
  }

  const payment = getOrderPayment(order);
  if (!payment) {
    const message = order.paid_at || order.status === "paid" ? "Заказ уже оплачен." : "Этот заказ больше не ожидает оплаты.";
    return NextResponse.json({ error: message }, { status: 409 });
  }
  if (Date.now() >= payment.expiresAt) {
    return NextResponse.json({ error: "Срок оплаты заказа истёк." }, { status: 410 });
  }
  return NextResponse.json({ payLink: payment.payLink }, { headers: { "Cache-Control": "private, no-store" } });
}
