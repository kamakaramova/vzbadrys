"use client";

import { useSyncExternalStore } from "react";
import { isNewYearDeliveryActive, NEW_YEAR_DELIVERY } from "./deliveryPricing";

const campaignBoundaries = [Date.parse(NEW_YEAR_DELIVERY.startsAt), Date.parse(NEW_YEAR_DELIVERY.endsAt)];

function subscribe(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout>;

  function schedule() {
    const now = Date.now();
    const next = campaignBoundaries.find((boundary) => boundary > now);
    if (next === undefined) return;
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, Math.min(next - now, 2_147_483_647));
  }

  schedule();
  return () => clearTimeout(timer);
}

export function useNewYearDelivery() {
  return useSyncExternalStore(subscribe, isNewYearDeliveryActive, () => false);
}
