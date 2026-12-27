import assert from "node:assert/strict";
import test from "node:test";

import { getOrderPayment, ownsOrderPayment, PAYMENT_LINK_DURATION_MS } from "../src/lib/orderPayment.ts";

const user = { id: "buyer", email: "buyer@example.test", email_confirmed_at: "2026-12-01T10:00:00Z" };
const pendingOrder = {
  user_id: user.id,
  customer: { email: user.email },
  status: "awaiting_payment",
  created_at: "2026-12-27T11:20:46.572Z",
  ozon_order_id: "ozon-order-id",
  ozon_pay_link: "https://checkout.ozon.ru/order/test",
  bonus_spent: 59,
};

test("only the order owner can resume payment, with confirmed email matching for guest orders", () => {
  assert.equal(ownsOrderPayment(pendingOrder, user), true);
  assert.equal(ownsOrderPayment({ ...pendingOrder, user_id: "other-account" }, user), false);
  assert.equal(ownsOrderPayment({ ...pendingOrder, user_id: null }, user), true);
  assert.equal(ownsOrderPayment({ ...pendingOrder, user_id: null }, { ...user, email_confirmed_at: null }), false);
  assert.equal(ownsOrderPayment({ ...pendingOrder, user_id: null }, { ...user, email: "other@example.test" }), false);
});

test("resuming payment retains the exact Ozon deadline, with a fallback for older orders", () => {
  const paymentExpiresAt = "2026-12-27T12:20:40.000Z";
  assert.equal(getOrderPayment({ ...pendingOrder, delivery: { paymentExpiresAt } }).expiresAt, Date.parse(paymentExpiresAt));
  assert.equal(getOrderPayment(pendingOrder).expiresAt, Date.parse(pendingOrder.created_at) + PAYMENT_LINK_DURATION_MS);
  assert.equal(getOrderPayment(pendingOrder).bonusSpent, 59);
});

test("only an unpaid order with an HTTPS Ozon payment link can be resumed", () => {
  assert.equal(getOrderPayment({ ...pendingOrder, status: "paid" }), null);
  assert.equal(getOrderPayment({ ...pendingOrder, paid_at: "2026-12-27T11:42:00Z" }), null);
  assert.equal(getOrderPayment({ ...pendingOrder, status: "payment_failed" }), null);
  assert.equal(getOrderPayment({ ...pendingOrder, ozon_order_id: null }), null);
  assert.equal(getOrderPayment({ ...pendingOrder, ozon_pay_link: "http://checkout.ozon.ru/order/test" }), null);
  assert.equal(getOrderPayment({ ...pendingOrder, ozon_pay_link: "https://checkout.ozon.ru.example.test/order/test" }), null);
});
