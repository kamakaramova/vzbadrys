import assert from "node:assert/strict";
import test from "node:test";

import { pickupPointAddress, resolvePickupPoint } from "../src/lib/pickupPoints.ts";

test("the selected pickup point determines the saved address", () => {
  const point = resolvePickupPoint({
    pickupPointId: "stolbishche-leskhozovskaya",
    city: "Казань",
    address: "ул. Айдарова, 15",
  });
  assert.equal(pickupPointAddress(point), "Столбище, ул. Лесхозовская, 24а");
  assert.equal(pickupPointAddress(resolvePickupPoint({ pickupPointId: "kazan-aidarova" })), "Казань, ул. Айдарова, 15");
});

test("legacy checkout still resolves Kazan, while missing or unknown selections are rejected", () => {
  const legacy = { city: "Казань", address: "ул. Айдарова, 15" };
  assert.equal(resolvePickupPoint(legacy)?.id, "kazan-aidarova");
  assert.equal(resolvePickupPoint({ ...legacy, pickupPointId: "unknown" }), undefined);
  assert.equal(resolvePickupPoint({ pickupPointId: null }), undefined);
  assert.equal(resolvePickupPoint({}), undefined);
});
