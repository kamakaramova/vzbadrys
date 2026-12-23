export function productIdFromCartId(cartId: string) {
  return cartId.replace(/-\d+(?:g|sticks)$/, "");
}

export function stickPackCartId(productId: string, sticks: number) {
  return `${productId}-${sticks}sticks`;
}
