import assert from "node:assert/strict";
import test from "node:test";

import { buildBundleOrderLines, bundleComponentPrices, HEALTH_BUNDLE_ID, resolveBundleComponents, withBundleAvailability } from "../src/lib/bundle.ts";
import { getFiscalProductDetails } from "../src/lib/fiscalProductNames.ts";

test("fixed bundle price is allocated exactly across three physical products", () => {
  const prices = bundleComponentPrices(1990, [868, 901, 715]);
  assert.equal(prices.length, 3);
  assert.equal(prices.reduce((sum, value) => sum + value, 0), 1990);
  assert.ok(prices.every((value) => Number.isInteger(value) && value > 0));
  assert.equal(prices.reduce((sum, value) => sum + value * 2, 0), 3980);
});

test("one or two bundles appear as one cart item but allocate all physical bottles", () => {
  const bundle = { id: HEALTH_BUNDLE_ID, name: "Набор", price: 1990, category: "bads" };
  const catalogue = [
    { id: "magniy-citrat-b6", name: "Цитрат", price: 868, category: "bads" },
    { id: "magniy-bisglitinat", name: "Хелат", price: 901, category: "bads" },
    { id: "selen-tsink", name: "Цинк + Селен", price: 715, category: "bads" },
  ];
  const parts = resolveBundleComponents(bundle, new Map(catalogue.map((product) => [product.id, product])));
  for (const quantity of [1, 2]) {
    const lines = buildBundleOrderLines(bundle, parts, quantity, getFiscalProductDetails);
    assert.equal(lines.length, 4);
    assert.equal(lines.filter((line) => line.hiddenInOrder !== true).length, 1);
    assert.equal(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0), 1990 * quantity);
    assert.deepEqual(lines.slice(1).map((line) => line.stockAmount), [quantity, quantity, quantity]);
    assert.ok(lines.slice(1).every((line) => line.needMark));
  }
});

test("bundle stock follows the scarcest bottle and hides when one is unavailable", () => {
  const catalogue = [
    { id: HEALTH_BUNDLE_ID, bundleEnabled: true, inStock: true },
    { id: "magniy-citrat-b6", category: "bads", stockQty: 8, inStock: true },
    { id: "magniy-bisglitinat", category: "bads", stockQty: 2, inStock: true },
    { id: "selen-tsink", category: "bads", stockQty: 5, inStock: true },
  ];
  const available = withBundleAvailability(catalogue).find((item) => item.id === HEALTH_BUNDLE_ID);
  assert.equal(available.stockQty, 2);
  assert.equal(available.inStock, true);

  const soldOut = catalogue.map((item) => item.id === "selen-tsink" ? { ...item, stockQty: 0, inStock: false } : item);
  const unavailable = withBundleAvailability(soldOut).find((item) => item.id === HEALTH_BUNDLE_ID);
  assert.equal(unavailable.stockQty, 0);
  assert.equal(unavailable.inStock, false);

  const unknownStock = catalogue.map((item) => item.id === "magniy-bisglitinat" ? { ...item, stockQty: undefined } : item);
  assert.equal(withBundleAvailability(unknownStock).find((item) => item.id === HEALTH_BUNDLE_ID).inStock, false);
});

test("collagen is not marked separately or as a component of a mixed bundle", () => {
  const collagen = {
    id: "collagen-cherry", category: "bads", name: "Коллаген в форме желе",
    stickPacks: [{ sticks: 10, price: 1485 }],
  };
  const magnesium = { id: "magniy-bisglitinat", category: "bads", name: "Магния хелат", price: 901 };
  const bundle = {
    id: "test-collagen-bundle", category: "bads", name: "Набор", price: 1908.80,
    bundleComponents: [{ productId: magnesium.id, quantity: 1 }, { productId: collagen.id, quantity: 1, stickPack: 10 }],
  };
  const parts = resolveBundleComponents(bundle, new Map([magnesium, collagen].map((product) => [product.id, product])));
  const lines = buildBundleOrderLines(bundle, parts, 1, getFiscalProductDetails);
  assert.deepEqual(getFiscalProductDetails(collagen, "Коллаген, 10 стиков"), {
    fiscalName: "Коллаген, 10 стиков",
    needMark: false,
  });
  assert.deepEqual(lines.filter((line) => !line.bundleDisplayOnly).map((line) => [line.productId, line.needMark, line.stockAmount]), [
    [magnesium.id, true, 1],
    [collagen.id, false, 10],
  ]);
});
