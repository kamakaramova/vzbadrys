"use client";

import { useEffect, useState } from "react";
import { Clock, CreditCard } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useAuthStore, type Order } from "@/store/authStore";

function formatRemaining(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function OrderPayment({
  orderId,
  total,
  payment,
}: {
  orderId: string;
  total: number;
  payment: NonNullable<Order["payment"]>;
}) {
  const { expiresAt, bonusSpent } = payment;
  const [now, setNow] = useState(() => Date.now());
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const loadOrders = useAuthStore((state) => state.loadOrders);
  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = secondsLeft === 0;

  useEffect(() => {
    if (expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expired]);

  async function continuePayment() {
    if (opening || Date.now() >= expiresAt) {
      setNow(Date.now());
      return;
    }
    setOpening(true);
    setError("");
    try {
      const { data } = await supabase?.auth.getSession() ?? {};
      const token = data?.session?.access_token;
      if (!token) throw new Error("Войдите в личный кабинет повторно.");
      const response = await fetch(`/api/account/orders/${encodeURIComponent(orderId)}/payment`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.payLink !== "string") {
        if (response.status === 410) setNow(expiresAt);
        if (response.status === 409) void loadOrders().catch(() => undefined);
        throw new Error(result.error || "Не удалось открыть оплату. Попробуйте ещё раз.");
      }
      if (Date.now() >= expiresAt) {
        setNow(Date.now());
        return;
      }
      window.location.assign(result.payLink);
    } catch (failure) {
      setError(failure instanceof Error && failure.name === "Error" ? failure.message : "Не удалось открыть оплату. Попробуйте ещё раз.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-[#f0e8e0] bg-[#fdf7f2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#733f2a]">
          <Clock size={16} aria-hidden="true" />
          {expired ? "Срок оплаты истёк" : "Ссылка действует ещё"}
          {!expired && <span role="timer" className="rounded-md bg-[#f3dfd1] px-2 py-0.5 tabular-nums">{formatRemaining(secondsLeft)}</span>}
        </p>
        {bonusSpent > 0 && (
          <p className="mt-1 text-xs leading-relaxed text-[#6b5750]">
            {expired
              ? "Если оплата не прошла, бонусы вернутся после проверки статуса платежа."
              : `Сумма к оплате уже уменьшена на ${bonusSpent.toLocaleString("ru-RU")} ₽ за счёт бонусов.`}
          </p>
        )}
        {error && !expired && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
      </div>
      {!expired && (
        <button type="button" onClick={() => void continuePayment()} disabled={opening} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#a84e2a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#8e4022] disabled:opacity-60">
          <CreditCard size={16} aria-hidden="true" />
          {opening ? "Открываем оплату…" : `Оплатить ${total.toLocaleString("ru-RU")} ₽`}
        </button>
      )}
    </div>
  );
}
