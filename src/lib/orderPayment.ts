export const PAYMENT_LINK_DURATION_MS = 60 * 60 * 1000;

type OrderPaymentRow = {
  user_id?: unknown;
  customer?: unknown;
  delivery?: unknown;
  status?: unknown;
  paid_at?: unknown;
  created_at?: unknown;
  ozon_order_id?: unknown;
  ozon_pay_link?: unknown;
  bonus_spent?: unknown;
};

type OrderPaymentUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
};

export function ownsOrderPayment(order: OrderPaymentRow, user: OrderPaymentUser) {
  if (order.user_id) return order.user_id === user.id;
  const email = user.email?.trim().toLowerCase();
  const customer = order.customer as { email?: unknown } | null | undefined;
  return Boolean(user.email_confirmed_at && email && String(customer?.email ?? "").trim().toLowerCase() === email);
}

export function getOrderPayment(order: OrderPaymentRow) {
  if (order.status !== "awaiting_payment" || order.paid_at || !order.ozon_order_id) return null;
  const payLink = URL.parse(String(order.ozon_pay_link ?? ""));
  if (!payLink || payLink.protocol !== "https:" || !payLink.hostname.endsWith(".ozon.ru") || payLink.username || payLink.password) {
    return null;
  }

  const delivery = order.delivery as { paymentExpiresAt?: string } | null | undefined;
  const savedExpiry = Date.parse(delivery?.paymentExpiresAt ?? "");
  const expiresAt = Number.isFinite(savedExpiry)
    ? savedExpiry
    : Date.parse(String(order.created_at ?? "")) + PAYMENT_LINK_DURATION_MS;
  if (!Number.isFinite(expiresAt)) return null;
  return { expiresAt, bonusSpent: Number(order.bonus_spent ?? 0), payLink: payLink.href };
}
