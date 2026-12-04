import "server-only";

import { allocateOrderStock } from "@/lib/stock";
import { emailAddressFromOrder, toEmailOrder, type PaymentOrderRow } from "@/lib/email/order";
import { sendEmail } from "@/lib/email/send";
import { orderEmail } from "@/lib/email/templates";
import { ensureOrderReward, findConfirmedUserByEmail, REFERRER_FIRST_ORDER_BONUS } from "@/lib/loyalty";
import { getServerSupabase } from "@/lib/supabaseServer";
import { normalizeOzonPaymentProviderStatus } from "@/lib/ozonPaymentProtocol";
import { DELIVERY_PROMO } from "@/lib/deliveryPromo";

type Database = NonNullable<ReturnType<typeof getServerSupabase>>;

type RewardOrder = {
  id: unknown;
  user_id: unknown;
  customer: unknown;
  amount_kopecks: unknown;
};

async function ensurePaidOrderReward(db: Database, order: RewardOrder) {
  let rewardUserId = order.user_id ? String(order.user_id) : "";
  if (!rewardUserId) {
    const customer = (order.customer ?? {}) as Record<string, unknown>;
    const matchedUser = await findConfirmedUserByEmail(db, String(customer.email ?? ""));
    rewardUserId = matchedUser?.id || "";
    if (rewardUserId) {
      await db.from("payment_orders").update({ user_id: rewardUserId }).eq("id", order.id).is("user_id", null);
    }
  }
  if (rewardUserId) {
    await ensureOrderReward(db, {
      id: String(order.id),
      userId: rewardUserId,
      amountKopecks: Number(order.amount_kopecks || 0),
    });
  }
  return rewardUserId;
}

type ApplyPaymentStatusParams = {
  db: Database;
  ozonOrderId: string;
  externalOrderId?: string;
  status: string;
  transactionId?: string;
  paymentMethod?: string;
  isTest?: boolean;
  expectedAmount?: number;
  expectedCurrency?: string;
};

export type ApplyPaymentStatusResult = { ok: true; changed: boolean } | { ok: false; error: string };

/**
 * Единственная точка, в которой статус Ozon становится статусом заказа.
 * Её используют и подписанный webhook, и ручная сверка из админки.
 */
export async function applyOzonPaymentStatus({
  db,
  ozonOrderId,
  externalOrderId,
  status,
  transactionId: _transactionId,
  paymentMethod,
  isTest,
  expectedAmount,
  expectedCurrency,
}: ApplyPaymentStatusParams): Promise<ApplyPaymentStatusResult> {
  let orderQuery = db
    .from("payment_orders")
    .select("id, ozon_order_id, status, amount_kopecks, customer, items, delivery, stock_written_off, user_id, promo_code, referral_owner_id");
  orderQuery = externalOrderId
    ? orderQuery.eq("id", externalOrderId)
    : orderQuery.eq("ozon_order_id", ozonOrderId);
  const { data: order, error: orderError } = await orderQuery.maybeSingle();
  if (orderError || !order) return { ok: false, error: "order_not_found" };
  if (order.ozon_order_id && order.ozon_order_id !== ozonOrderId) return { ok: false, error: "order_mismatch" };
  if (expectedAmount != null && Number(order.amount_kopecks) !== expectedAmount) return { ok: false, error: "amount_mismatch" };
  if (expectedCurrency && expectedCurrency !== "643") return { ok: false, error: "currency_mismatch" };

  const normalizedStatus = normalizeOzonPaymentProviderStatus(status);
  const now = new Date().toISOString();

  if (["completed", "paid"].includes(normalizedStatus)) {
    if (order.status === "paid") {
      // Повторный webhook — это одновременно безопасная самопроверка:
      // если оплата уже записана, но вторичное начисление однажды не прошло,
      // восстанавливаем его идемпотентно.
      await ensurePaidOrderReward(db, order);
      if (order.promo_code && order.promo_code !== DELIVERY_PROMO.code) {
        await db.rpc("promo_sync_usage_count", { p_code: String(order.promo_code) });
      }
      return { ok: true, changed: false };
    }

    const { data: claimed, error: claimError } = await db
      .from("payment_orders")
      .update({ status: "processing_payment", updated_at: now })
      .eq("id", order.id)
      .eq("status", order.status)
      .select("id")
      .maybeSingle();
    if (claimError) return { ok: false, error: "claim_failed" };
    if (!claimed) return { ok: true, changed: false };

    try {
      if (!order.stock_written_off) {
        const lines = (order.items ?? []) as { productId?: string; stockAmount?: number }[];
        await allocateOrderStock(
          db,
          String(order.id),
          lines.map((line) => ({ id: line.productId || "", amount: Number(line.stockAmount) })),
        );
      }
      const { error: paidError } = await db.from("payment_orders").update({
        status: "paid",
        ozon_order_id: ozonOrderId,
        payment_method: paymentMethod || null,
        is_test: Boolean(isTest),
        stock_written_off: true,
        paid_at: now,
        updated_at: now,
      }).eq("id", order.id);
      if (paidError) throw new Error(paidError.message);

      await db.from("bonus_ledger").update({ status: "posted" }).eq("order_id", order.id).eq("status", "reserved");
      const rewardUserId = await ensurePaidOrderReward(db, order);
      if (rewardUserId) {
        if (order.referral_owner_id && order.referral_owner_id !== rewardUserId) {
          const { error: rewardClaimError } = await db.from("referral_rewards").insert({
            referred_user_id: rewardUserId,
            referrer_user_id: order.referral_owner_id,
            order_id: order.id,
          });
          if (!rewardClaimError) {
            await db.from("bonus_ledger").insert({
              user_id: order.referral_owner_id,
              amount: REFERRER_FIRST_ORDER_BONUS,
              kind: "referral_reward",
              order_id: order.id,
              status: "posted",
            });
          }
        }
      }
      if (order.promo_code && order.promo_code !== DELIVERY_PROMO.code) {
        const { error: usageError } = await db.rpc("promo_sync_usage_count", { p_code: String(order.promo_code) });
        if (usageError) console.warn("Could not sync promo usage count for paid order", order.id);
      }

      const emailOrder = toEmailOrder(order as PaymentOrderRow);
      const recipient = emailAddressFromOrder(order as PaymentOrderRow);
      if (recipient) {
        const message = orderEmail("paid", emailOrder);
        await sendEmail({ db, to: recipient, subject: message.subject, html: message.html, kind: "payment_paid", orderId: order.id, dedupeKey: `${order.id}:payment_paid` }).catch(() => undefined);
      }
      return { ok: true, changed: true };
    } catch {
      // Статус paid записывается до вторичных действий (бонусы, письмо и т. п.).
      // Если одно из них упало уже после успешной фиксации оплаты, не затираем paid
      // поздней ошибкой обработки.
      await db
        .from("payment_orders")
        .update({ status: "payment_processing_error", updated_at: new Date().toISOString() })
        .eq("id", order.id)
        .neq("status", "paid");
      return { ok: false, error: "payment_processing_failed" };
    }
  }

  if (["rejected", "failed", "cancelled", "canceled", "expired", "refunded"].includes(normalizedStatus)) {
    if (["payment_failed", "paid"].includes(String(order.status))) return { ok: true, changed: false };
    await db.from("bonus_ledger").update({ status: "reversed" }).eq("order_id", order.id).eq("status", "reserved");
    const { error } = await db.from("payment_orders").update({
      status: "payment_failed",
      payment_method: paymentMethod || null,
      is_test: Boolean(isTest),
      updated_at: now,
    }).eq("id", order.id).neq("status", "paid");
    if (error) return { ok: false, error: "update_failed" };

    const emailOrder = toEmailOrder(order as PaymentOrderRow);
    const recipient = emailAddressFromOrder(order as PaymentOrderRow);
    if (recipient) {
      const message = orderEmail("payment_failed", emailOrder);
      await sendEmail({
        db,
        to: recipient,
        subject: message.subject,
        html: message.html,
        kind: "payment_failed",
        orderId: order.id,
        dedupeKey: `${order.id}:payment_failed`,
      }).catch(() => undefined);
    }
    return { ok: true, changed: true };
  }

  if (["authorized", "authorised"].includes(normalizedStatus)) {
    if (["authorized", "paid"].includes(String(order.status))) return { ok: true, changed: false };
    const { error } = await db.from("payment_orders").update({
      status: "authorized",
      payment_method: paymentMethod || null,
      is_test: Boolean(isTest),
      updated_at: now,
    }).eq("id", order.id).neq("status", "paid");
    return error ? { ok: false, error: "update_failed" } : { ok: true, changed: true };
  }

  return { ok: true, changed: false };
}
