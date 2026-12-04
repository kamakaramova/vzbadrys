import { NextRequest, NextResponse } from "next/server";

import { getServerSupabase } from "@/lib/supabaseServer";
import { isAdminAuthorized } from "@/lib/adminAuth";
import { summarizeReferralOrders, type ReferralOrderRow } from "@/lib/referralOrderSummary";
import { DELIVERY_PROMO, isDeliveryPromoActive } from "@/lib/deliveryPromo";

type OrderRow = ReferralOrderRow & {
  promo_code: string | null;
  promo_discount_percent: number | null;
};

type PromoRow = {
  code: string;
  owner_name: string | null;
  discount_percent: number;
  active: boolean;
  usage_count: number;
};

type PromoOrder = { id: string; buyerName: string; amount: number; date: string };
type PromoStats = { code: string; ownerName: string | null; discountPercent: number; active: boolean; paidOrders: number; revenue: number; recordedUses: number; orders?: PromoOrder[] };

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const db = getServerSupabase();
  if (!db) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const [promos, orders, deliveryOrders] = await Promise.all([
    db.from("promo_codes").select("code, owner_name, discount_percent, active, usage_count"),
    db.from("payment_orders").select("id,amount_kopecks,customer,paid_at,created_at,promo_code,promo_discount_percent,referral_code,referral_owner_id,referral_discount_percent").eq("status", "paid"),
    db.from("payment_orders").select("id,amount_kopecks,customer,paid_at,created_at").eq("status", "paid").eq("promo_code", DELIVERY_PROMO.code).order("paid_at", { ascending: false }),
  ]);
  if (promos.error || orders.error || deliveryOrders.error) {
    return NextResponse.json({ error: "Не удалось загрузить статистику" }, { status: 500 });
  }

  const promoByCode = new Map<string, PromoRow>();
  for (const row of (promos.data ?? []) as PromoRow[]) promoByCode.set(row.code, row);

  const promoStats = new Map<string, PromoStats>();
  const referralStats = summarizeReferralOrders((orders.data ?? []) as OrderRow[]);

  for (const row of (orders.data ?? []) as OrderRow[]) {
    const total = Number(row.amount_kopecks || 0) / 100;
    if (row.promo_code) {
      const promo = promoByCode.get(row.promo_code);
      const current = promoStats.get(row.promo_code) ?? {
        code: row.promo_code,
        ownerName: promo?.owner_name ?? null,
        discountPercent: Number(row.promo_discount_percent || promo?.discount_percent || 0),
        active: Boolean(promo?.active),
        paidOrders: 0,
        revenue: 0,
        recordedUses: Number(promo?.usage_count || 0),
      };
      current.paidOrders += 1;
      current.revenue += total;
      promoStats.set(row.promo_code, current);
    }
  }

  for (const promo of promoByCode.values()) {
    if (!promoStats.has(promo.code)) {
      promoStats.set(promo.code, {
        code: promo.code,
        ownerName: promo.owner_name,
        discountPercent: Number(promo.discount_percent),
        active: promo.active,
        paidOrders: 0,
        revenue: 0,
        recordedUses: Number(promo.usage_count || 0),
      });
    }
  }

  const deliveryPromoOrders: PromoOrder[] = (deliveryOrders.data ?? []).map((row) => ({
    id: row.id,
    buyerName: [row.customer?.name, row.customer?.surname]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .map((part) => part.trim())
      .join(" ") || "Имя не указано",
    amount: Number(row.amount_kopecks ?? 0) / 100,
    date: row.paid_at || row.created_at || "",
  }));
  promoStats.set(DELIVERY_PROMO.code, {
    code: DELIVERY_PROMO.code,
    ownerName: null,
    discountPercent: 0,
    active: isDeliveryPromoActive(),
    paidOrders: deliveryPromoOrders.length,
    revenue: deliveryPromoOrders.reduce((total, order) => total + order.amount, 0),
    recordedUses: deliveryPromoOrders.length,
    orders: deliveryPromoOrders,
  });

  const users = new Map<string, { name: string; email: string }>();
  let page = 1;
  while (page <= 20) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return NextResponse.json({ error: "Не удалось загрузить владельцев реферальных кодов" }, { status: 500 });
    for (const user of data.users) {
      users.set(user.id, {
        name: String(user.user_metadata?.name || user.email?.split("@")[0] || "Покупатель"),
        email: user.email || "",
      });
    }
    if (data.users.length < 1000) break;
    page += 1;
  }

  return NextResponse.json({
    promos: [...promoStats.values()].sort((a, b) => b.paidOrders - a.paidOrders || b.revenue - a.revenue || a.code.localeCompare(b.code)),
    referrals: referralStats
      .map((item) => ({ ...item, ownerName: users.get(item.ownerId)?.name || "Покупатель", ownerEmail: users.get(item.ownerId)?.email || "" }))
      .sort((a, b) => b.paidOrders - a.paidOrders || b.revenue - a.revenue || a.code.localeCompare(b.code)),
  }, { headers: { "cache-control": "no-store" } });
}
