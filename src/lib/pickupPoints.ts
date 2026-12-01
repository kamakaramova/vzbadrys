export const PICKUP_POINTS = [
  { id: "kazan-aidarova", city: "Казань", address: "ул. Айдарова, 15" },
  { id: "stolbishche-leskhozovskaya", city: "Столбище", address: "ул. Лесхозовская, 24а" },
] as const;

export type PickupPoint = (typeof PICKUP_POINTS)[number];
export const [KAZAN_PICKUP_POINT] = PICKUP_POINTS;

export function pickupPointAddress(point: PickupPoint) {
  return `${point.city}, ${point.address}`;
}

export function resolvePickupPoint({ pickupPointId, city, address }: {
  pickupPointId?: unknown;
  city?: unknown;
  address?: unknown;
}) {
  if (pickupPointId !== undefined) return PICKUP_POINTS.find((point) => point.id === pickupPointId);

  // Формы, открытые до обновления, отправляют старый адрес без идентификатора.
  if (city === KAZAN_PICKUP_POINT.city && address === KAZAN_PICKUP_POINT.address) {
    return KAZAN_PICKUP_POINT;
  }
}
