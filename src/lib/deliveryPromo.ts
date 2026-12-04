export const DELIVERY_PROMO = {
  code: "ДОСТАВКА",
  startsAt: "2026-12-04T00:00:00+03:00",
  endsAt: "2026-12-06T00:00:00+03:00",
} as const;

export function isDeliveryPromoActive(now = Date.now()) {
  return now >= Date.parse(DELIVERY_PROMO.startsAt) && now < Date.parse(DELIVERY_PROMO.endsAt);
}
