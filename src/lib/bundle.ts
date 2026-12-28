import type { Product } from "@/lib/products";

export const HEALTH_BUNDLE_ID = "nabor-magniy-tsink-selen";
const HEALTH_BUNDLE_COMPONENTS = [
  "magniy-citrat-b6",
  "magniy-bisglitinat",
  "selen-tsink",
].map((productId) => ({ productId, quantity: 1 }));

export function getBundleComponents(product: Pick<Product, "id" | "bundleComponents">): NonNullable<Product["bundleComponents"]> {
  if (product.id === HEALTH_BUNDLE_ID) return HEALTH_BUNDLE_COMPONENTS;
  return product.bundleComponents ?? [];
}

export function comparesBundlePrices(product: Product) {
  return getBundleComponents(product).some((component) => component.stickPack !== undefined);
}

type ResolvedComponent = { product: Product; quantity: number; price: number; stockPerUnit: number; packLabel?: string };

export function resolveBundleComponents(bundle: Product, catalogue: ReadonlyMap<string, Product>): ResolvedComponent[] | null {
  const resolved: ResolvedComponent[] = [];
  const productIds = new Set<string>();
  for (const component of getBundleComponents(bundle)) {
    const product = catalogue.get(component.productId);
    if (!product || product.category !== "bads" || getBundleComponents(product).length || productIds.has(product.id)
      || !Number.isSafeInteger(component.quantity) || component.quantity < 1) return null;

    const pack = product.stickPacks?.find((option) => option.sticks === component.stickPack);
    if ((product.stickPacks?.length || component.stickPack !== undefined) && !pack) return null;
    productIds.add(product.id);
    resolved.push({
      product,
      quantity: component.quantity,
      price: pack?.price ?? product.price,
      stockPerUnit: pack?.sticks ?? 1,
      packLabel: pack ? `${pack.sticks} стиков` : undefined,
    });
  }
  return resolved.length ? resolved : null;
}

export function withBundleAvailability(catalogue: Product[]): Product[] {
  const byId = new Map(catalogue.map((product) => [product.id, product]));
  return catalogue.map((product) => {
    if (!getBundleComponents(product).length) {
      return product.preview && product.inStock ? { ...product, inStock: false } : product;
    }

    const parts = resolveBundleComponents(product, byId);
    const stockQty = parts?.every(({ product: part }) => Number.isSafeInteger(part.stockQty) && part.stockQty! >= 0)
      ? Math.min(...parts.map(({ product: part, quantity, stockPerUnit }) => Math.floor(part.stockQty! / (quantity * stockPerUnit))))
      : undefined;
    const inStock = Boolean(!product.preview && product.bundleEnabled !== false && stockQty && parts?.every(({ product: part }) => part.inStock && !part.preview));
    if (!comparesBundlePrices(product)) return { ...product, stockQty, inStock };

    const separatePrice = Math.round((parts ?? []).reduce((total, part) => total + part.price * part.quantity, 0) * 100) / 100;
    return { ...product, stockQty, inStock, oldPrice: separatePrice > product.price ? separatePrice : undefined };
  });
}

export function isVisibleOrderLine(line: Record<string, unknown>) {
  return line.hiddenInOrder !== true;
}

// Для целорублёвого комплекта сохраняем прежнее распределение по рублям.
// Дробную цену распределяем по копейкам, остаток отдаём последней позиции.
export function bundleComponentPrices(bundlePrice: number, componentPrices: number[]) {
  const validPrice = (price: number) => price > 0 && Number.isSafeInteger(Math.round(price * 100))
    && Math.abs(price * 100 - Math.round(price * 100)) < 0.000001;
  if (!validPrice(bundlePrice) || componentPrices.length === 0 || componentPrices.some((price) => !validPrice(price))) {
    throw new Error("Некорректная цена набора");
  }
  const scale = Number.isInteger(bundlePrice) && componentPrices.every(Number.isInteger) ? 1 : 100;
  const amount = Math.round(bundlePrice * scale);
  const weights = componentPrices.map((price) => Math.round(price * scale));
  const total = weights.reduce((sum, price) => sum + price, 0);
  let allocated = 0;
  return weights.map((weight, index) => {
    const share = index === weights.length - 1 ? amount - allocated : Math.floor((weight * amount) / total);
    allocated += share;
    return share / scale;
  });
}

export function buildBundleOrderLines(
  bundle: Product,
  parts: ResolvedComponent[],
  quantity: number,
  fiscalDetails: (product: Product, name: string) => { fiscalName: string; needMark: boolean },
) {
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || parts.length === 0) {
    throw new Error("Некорректный состав набора");
  }
  const units = parts.flatMap((part) => Array.from({ length: part.quantity }, (_, index) => ({ ...part, index })));
  const prices = bundleComponentPrices(bundle.price, units.map((part) => part.price));
  return [
    {
      cartId: bundle.id, productId: bundle.id, name: bundle.name,
      fiscalName: bundle.name, needMark: false,
      quantity, unitPrice: 0, displayUnitPrice: bundle.price,
      stockAmount: 0, category: bundle.category, bundleDisplayOnly: true,
    },
    ...units.map((part, index) => {
      const { product, packLabel } = part;
      const name = packLabel ? `${product.name}, ${packLabel}` : product.name;
      const cartId = `${bundle.id}:${product.id}${part.quantity > 1 ? `:${part.index + 1}` : ""}`;
      return {
        cartId, productId: product.id, name, ...fiscalDetails(product, name),
        quantity, unitPrice: prices[index], stockAmount: quantity * part.stockPerUnit,
        category: product.category, hiddenInOrder: true, bundleParentId: bundle.id,
      };
    }),
  ];
}
