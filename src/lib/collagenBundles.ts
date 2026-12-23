import type { Product } from "./products";
import { productImagePaths } from "./productImages";

const offers = [
  {
    shortName: "Набор для красоты", form: "Магний хелат",
    name: "Набор для красоты: Магния хелат оптимум (Бисглицинат), 120 капсул, Селен+цинк максимум, 90 капсул, Коллаген в форме желе с натуральным соком вишни, 10 стиков",
    slug: "helat", sku: "VZB-KIT-MGB-COL10", productId: "magniy-bisglitinat", price: 2480.8,
  },
  {
    shortName: "Набор для заботы", form: "Магний цитрат + B6",
    name: "Набор для заботы: Магний цитрат + B6 120 капсул, Селен+цинк максимум, 90 капсул, Коллаген в форме желе с натуральным соком вишни, 10 стиков",
    slug: "citrat", sku: "VZB-KIT-MGC-COL10", productId: "magniy-citrat-b6", price: 2446.4,
  },
];

export const collagenBundles: Product[] = offers.map(({ shortName, form, name, slug, sku, productId, price }) => ({
  id: `nabor-${slug}-tsink-selen-kollagen`,
  sku,
  name,
  shortName,
  category: "bads",
  price,
  images: productImagePaths(`nabor-${slug}-tsink-selen-kollagen`),
  badge: "Выгодно",
  description: `Собрали в одном наборе ${form.toLowerCase()}, цинк с селеном и 10 стиков коллагена в форме желе с натуральным соком вишни. Удобно заказать всё сразу, а набором дешевле.`,
  symptoms: [],
  composition: "Две баночки и 10 порционных стиков по 15\u00a0г. Полный состав каждого продукта, дозировки и противопоказания указаны в его карточке.",
  compositionDetails: [
    { title: `${form} · 120 капсул`, desc: "Одна баночка." },
    { title: "Цинк + селен · 90 капсул", desc: "Одна баночка." },
    { title: "Вишнёвый коллаген · 10 стиков", desc: "Порционное желе с натуральным соком вишни." },
  ],
  benefits: [],
  whoNeeds: [],
  qualityPoints: ["Две баночки и 10 стиков в одном заказе"],
  howToTake: "Рекомендации и противопоказания для каждого продукта есть в его карточке и на упаковке.",
  documents: [
    { name: `${form} · свидетельство о государственной регистрации`, url: `/docs/${productId}-sgr.pdf?v=20260810b` },
    { name: "Цинк + селен · свидетельство о государственной регистрации", url: "/docs/selen-tsink-sgr.pdf?v=20260810b" },
  ],
  inStock: false,
  preview: true,
  bundleEnabled: false,
  bundleComponents: [
    { productId, quantity: 1 },
    { productId: "selen-tsink", quantity: 1 },
    { productId: "collagen-cherry", quantity: 1, stickPack: 10 },
  ],
  weight: "2 баночки и 10 стиков",
  servings: 3,
}));
