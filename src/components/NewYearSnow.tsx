"use client";

import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { useNewYearDelivery } from "@/lib/useNewYearDelivery";

const snowflakes = [
  { left: 5, size: 23, duration: 28, delay: 7, drift: 22, opacity: 0.79 },
  { left: 20, size: 14, duration: 42, delay: 24, drift: -21, opacity: 0.61 },
  { left: 36, size: 19, duration: 34, delay: 27, drift: 28, opacity: 0.73 },
  { left: 53, size: 12, duration: 40, delay: 16, drift: -22, opacity: 0.59 },
  { left: 71, size: 22, duration: 29, delay: 13, drift: 24, opacity: 0.76 },
  { left: 91, size: 16, duration: 36, delay: 31, drift: -26, opacity: 0.68 },
  { left: 13, size: 11, duration: 44, delay: 19, drift: 19, opacity: 0.58 },
  { left: 27, size: 17, duration: 34, delay: 7, drift: -30, opacity: 0.68 },
  { left: 44, size: 25, duration: 26, delay: 14, drift: 39, opacity: 0.8 },
  { left: 62, size: 13, duration: 38, delay: 30, drift: -25, opacity: 0.63 },
  { left: 82, size: 18, duration: 32, delay: 17, drift: 30, opacity: 0.74 },
  { left: 95, size: 11, duration: 43, delay: 12, drift: -31, opacity: 0.56 },
];

export default function NewYearSnow() {
  const pathname = usePathname();
  const active = useNewYearDelivery();
  if (!active || pathname === "/admin" || pathname.startsWith("/admin/")) return null;

  return (
    <div aria-hidden="true" className="new-year-snow">
      {snowflakes.map(({ left, size, duration, delay, drift, opacity }) => (
        <span
          key={left}
          style={{
            left: `${left}%`,
            width: `${size}px`,
            opacity,
            animationDuration: `${duration}s`,
            animationDelay: `-${delay}s`,
            "--snow-drift": `${drift}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
