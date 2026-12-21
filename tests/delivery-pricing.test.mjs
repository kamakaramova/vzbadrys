import assert from "node:assert/strict";
import test from "node:test";

import { getDeliveryRestriction, getOzonPvzDeliveryPrice, isNewYearDeliveryActive } from "../src/lib/deliveryPricing.ts";

test("the New Year rate applies through December 31 in Moscow", () => {
  const campaignStarts = Date.parse("2026-12-20T21:00:00Z");
  const campaignEnds = Date.parse("2026-12-31T21:00:00Z");
  assert.equal(getOzonPvzDeliveryPrice(campaignStarts - 1), 250);
  assert.equal(getOzonPvzDeliveryPrice(campaignStarts), 100);
  assert.equal(getOzonPvzDeliveryPrice(campaignEnds - 1), 100);
  assert.equal(getOzonPvzDeliveryPrice(campaignEnds), 250);
  assert.equal(isNewYearDeliveryActive(campaignEnds), false);
});

test("a street or a settlement with the same name in another region does not block delivery", () => {
  assert.equal(getDeliveryRestriction({
    country: "Россия",
    region: "Ленинградская область",
    city: "Приморск",
    address: "ул. Калининградская, 5",
  }), null);
  assert.equal(getDeliveryRestriction({
    region: "Оренбургская область",
    city: "пос. Светлый",
    address: "ул. Гвардейская, 3",
  }), null);
});

test("an explicitly specified Kaliningrad region still blocks standard delivery", () => {
  for (const region of ["Калининградская область", "обл. Калининградская", "Калининград"]) {
    assert.equal(getDeliveryRestriction({ region, city: "Люблино" }), "kaliningrad");
  }
});

test("without a region the fallback uses the city name and ignores the street", () => {
  assert.equal(getDeliveryRestriction({ city: "г. Светлогорск" }), "kaliningrad");
  assert.equal(getDeliveryRestriction({ city: "Москва", address: "ул. Советская, 3" }), null);
  assert.equal(getDeliveryRestriction({ city: "Зеленоград", address: "ул. Калининградская, 5" }), null);
});

test("international delivery is still restricted", () => {
  assert.equal(getDeliveryRestriction({ country: "Казахстан", city: "Астана" }), "international");
  assert.equal(getDeliveryRestriction({ city: "Минск" }), "international");
});
