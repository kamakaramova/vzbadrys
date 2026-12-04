import assert from "node:assert/strict";
import test from "node:test";

import { isDeliveryPromoActive } from "../src/lib/deliveryPromo.ts";

test("free-delivery code is valid during December 4 and 5 in Moscow", () => {
  assert.equal(isDeliveryPromoActive(Date.parse("2026-12-03T20:59:59.999Z")), false);
  assert.equal(isDeliveryPromoActive(Date.parse("2026-12-03T21:00:00Z")), true);
  assert.equal(isDeliveryPromoActive(Date.parse("2026-12-05T20:59:59.999Z")), true);
  assert.equal(isDeliveryPromoActive(Date.parse("2026-12-05T21:00:00Z")), false);
});
