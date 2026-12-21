"use client";

import { usePathname } from "next/navigation";
import { useNewYearDelivery } from "@/lib/useNewYearDelivery";

export default function NewYearSnow() {
  const pathname = usePathname();
  const active = useNewYearDelivery();
  if (!active || pathname === "/admin" || pathname.startsWith("/admin/")) return null;

  return <div aria-hidden="true" className="new-year-snow" />;
}
