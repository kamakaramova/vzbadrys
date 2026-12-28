/**
 * Наименования для кассового чека и маркировки.
 *
 * Это не витринные названия: на сайте остаются короткие, понятные покупателю
 * названия. Здесь фиксируем формулировки, совпадающие с «Честным знаком».
 */
const FISCAL_PRODUCT_NAMES: Record<string, string> = {
  "magniy-bisglitinat": "Биологически активная добавка к пище «Магния хелат оптимум» («Magnesium chelate optimum»)",
  "magniy-citrat-b6": "Биологически активная добавка к пище «Магний цитрат+В6 оптимум (Magnesium Citrate+B6 optimum)»",
  "selen-tsink": "Биологически активная добавка к пище «Селен+цинк максимум» («Selenium+Zink maximum»)",
};

export function getFiscalProductDetails(product: { id: string; category: string }, fallbackName: string) {
  return {
    fiscalName: FISCAL_PRODUCT_NAMES[product.id] ?? fallbackName,
    // The collagen jelly is a food product displayed in the supplements catalogue.
    needMark: product.category === "bads" && product.id !== "collagen-cherry",
  };
}
