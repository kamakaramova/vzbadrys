// Конвенция фото товаров:
// Файлы в public/products/<id-товара>/ нумеруются по порядку, начиная с 1.
// они автоматически становятся каруселью на карточке и странице товара.
// Для БАДов явно задаём число файлов: так в галерею не попадает несуществующая
// «восьмая» картинка и порядок всегда остаётся 1, 2, 3…
const PRODUCT_GALLERIES: Record<string, { extension: "jpg" | "png" | "webp"; count: number; digits?: number }> = {
  "magniy-bisglitinat": { extension: "png", count: 7 },
  "magniy-citrat-b6": { extension: "jpg", count: 7 },
  "selen-tsink": { extension: "png", count: 6 },
  "collagen-cherry": { extension: "webp", count: 8, digits: 2 },
  "nabor-helat-tsink-selen-kollagen": { extension: "webp", count: 1, digits: 2 },
  "nabor-citrat-tsink-selen-kollagen": { extension: "webp", count: 1, digits: 2 },
};

export function productImagePaths(id: string, max = 8): string[] {
  if (id === "nabor-magniy-tsink-selen") return ["/hero-products.png"];
  const gallery = PRODUCT_GALLERIES[id];
  const extension = gallery?.extension ?? "jpg";
  const count = gallery ? Math.min(max, gallery.count) : max;
  return Array.from({ length: count }, (_, i) => {
    const number = String(i + 1).padStart(gallery?.digits ?? 1, "0");
    return `/products/${id}/${number}.${extension}`;
  });
}

export function productMainImage(product: { id: string; images: string[] }): string {
  // В базе встречаются старые пути к фото, а файловая галерея у основных БАДов
  // уже переехала в public/products/<id>/. Для них используем проверенный путь.
  if (product.id === "nabor-magniy-tsink-selen" || PRODUCT_GALLERIES[product.id]) {
    return productImagePaths(product.id, 1)[0];
  }
  return product.images[0] || productImagePaths(product.id, 1)[0];
}
