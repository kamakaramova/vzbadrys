"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";

import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { useCartStore } from "@/store/cartStore";

type PaymentState = "checking" | "paid" | "pending" | "failed";

export default function PaymentSuccessClient({ orderId }: { orderId: string }) {
  const clearCart = useCartStore((state) => state.clearCart);
  const [state, setState] = useState<PaymentState>("checking");
  const [isTest, setIsTest] = useState(false);
  const [isOzonDelivery, setIsOzonDelivery] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;

    const check = async () => {
      attempt += 1;
      try {
        const response = await fetch(`/api/ozon/order-status?order=${encodeURIComponent(orderId)}`, {
          cache: "no-store",
        });
        const data = await response.json();
        if (cancelled) return;
        if (response.ok && data.status === "paid") {
          setIsTest(Boolean(data.isTest));
          setIsOzonDelivery(data.isOzonDelivery === true);
          clearCart();
          setState("paid");
          return;
        }
        if (response.ok && data.status === "payment_failed") {
          setState("failed");
          return;
        }
      } catch {
        // Уведомление банка может прийти немного позже редиректа покупателя.
      }
      if (attempt < 8) timer = setTimeout(check, 1500);
      else setState("pending");
    };

    check();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [clearCart, orderId]);

  return (
    <>
      <Header />
      <main className="min-h-[70vh] flex items-center justify-center px-4 py-10 sm:py-16 bg-[#fdfcfb]">
        <div className="w-full max-w-lg bg-white border border-[#f0e8e0] rounded-3xl p-5 sm:p-8 text-center">
          {state === "checking" && (
            <>
              <LoaderCircle className="w-14 h-14 text-[#E8845A] animate-spin mx-auto mb-5" />
              <h1 className="text-2xl font-bold mb-3">Проверяем оплату</h1>
              <p className="text-sm text-[#6b6b6b]">Обычно это занимает несколько секунд. Не закрывайте страницу.</p>
            </>
          )}

          {state === "paid" && (
            <>
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-5">
                <Check className="text-green-600" size={32} />
              </div>
              <h1 className="text-2xl font-bold mb-3">Заказ получен</h1>
              <p className="text-[#6b6b6b] mb-2">Оплата заказа <strong className="text-[#1a1a1a]">{orderId}</strong> прошла успешно.</p>
              {isOzonDelivery && (
                <aside aria-labelledby="ozon-delivery-notice" className="my-5 rounded-2xl border border-[#d59b12] bg-[#ffe274] p-4 text-left text-[#302300] sm:p-5">
                  <h2 id="ozon-delivery-notice" className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                    <TriangleAlert size={18} className="shrink-0" aria-hidden="true" />
                    Важно для доставки в ПВЗ Ozon
                  </h2>
                  <p className="text-sm leading-relaxed">
                    При оформлении доставки Вашего заказа в ПВЗ у вас в приложении ОЗОН приходит сообщение:
                  </p>
                  <p className="mt-2 text-base font-extrabold leading-tight">Способ оплаты: Оплатит Заказчик.</p>
                  <p className="mt-3 text-sm leading-relaxed">
                    При доставке через Озон Заказчиком является компания взБАДрись, <strong>вам ничего оплачивать не нужно.</strong> Мы сами отправляем заказ, страхуем посылку и оплачиваем доставку.
                  </p>
                  <p className="mt-3 text-sm leading-relaxed">
                    К сожалению, это форма оповещения Озона — мы не можем ее отключить.
                  </p>
                </aside>
              )}
              <p className="text-sm text-[#6b6b6b] mb-7">Как только мы передадим заказ на сборку, а затем в доставку, о каждом шаге Вам будет приходить уведомление на электронную почту. Чек также поступит на указанный при оформлении email.</p>
              {isTest && <p className="text-xs font-semibold text-[#8b4513] bg-[#fff8f5] rounded-xl p-3 mb-6">Это тестовый заказ, деньги не списаны.</p>}
              <Link href="/catalog" className="inline-flex bg-[#E8845A] text-white font-semibold px-7 py-3 rounded-full hover:bg-[#d4703f] transition-colors">
                Вернуться в каталог
              </Link>
            </>
          )}

          {state === "pending" && (
            <>
              <h1 className="text-2xl font-bold mb-3">Платёж обрабатывается</h1>
              <p className="text-sm text-[#6b6b6b] mb-6">Банк ещё не прислал окончательное подтверждение. Заказ {orderId} сохранён, повторно оплачивать его не нужно.</p>
              <button onClick={() => window.location.reload()} className="bg-[#E8845A] text-white font-semibold px-7 py-3 rounded-full">
                Проверить ещё раз
              </button>
            </>
          )}

          {state === "failed" && (
            <>
              <h1 className="text-2xl font-bold mb-3">Оплата не прошла</h1>
              <p className="text-sm text-[#6b6b6b] mb-6">Товары остались в корзине. Вернитесь к оформлению и попробуйте ещё раз.</p>
              <Link href="/checkout" className="inline-flex bg-[#E8845A] text-white font-semibold px-7 py-3 rounded-full">
                Вернуться к оплате
              </Link>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
