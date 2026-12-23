import { productIdFromCartId } from "./cartProductId";

export function showsSupplementDisclaimer(productId: string, category: string) {
  return category === "bads" && productIdFromCartId(productId) !== "collagen-cherry";
}
