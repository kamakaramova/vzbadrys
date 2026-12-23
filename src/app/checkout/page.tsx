"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useCartStore } from "@/store/cartStore";
import { promoDiscountAmount as calculatePromoDiscountAmount } from "@/lib/promoRules";
import { useAuthStore } from "@/store/authStore";
import { supabase } from "@/lib/supabase";
import { useBonusBalance } from "@/lib/useBonusBalance";
import PochtaWidget, { PochtaPoint } from "@/components/PochtaWidget";
import PaymentLogos from "@/components/PaymentLogos";
import { productImagePaths } from "@/lib/productImages";
import { productIdFromCartId } from "@/lib/cartProductId";
import { showsSupplementDisclaimer } from "@/lib/productDisclaimer";
import { DELIVERY_CONTACT_EMAIL, getDeliveryRestriction, getOzonPvzDeliveryPrice } from "@/lib/deliveryPricing";
import { DELIVERY_PROMO, isDeliveryPromoActive } from "@/lib/deliveryPromo";
import { PICKUP_POINTS, pickupPointAddress, type PickupPoint } from "@/lib/pickupPoints";
import { Check, MapPin, Package, CreditCard, MessageSquare } from "lucide-react";
import ShippingDelayNotice from "@/components/ShippingDelayNotice";
import NewYearDeliveryNotice, { NewYearDeliveryDeadline } from "@/components/NewYearDeliveryNotice";
import { useNewYearDelivery } from "@/lib/useNewYearDelivery";

type DeliveryMethod = "pickup" | "sdek_pvz" | "yandex_pvz" | "ozon_pvz" | "pochta";
type PublicDeliverySettings = {
  enabled: Record<DeliveryMethod, boolean>;
  pochtaWidgetId: number;
};

const DEFAULT_DELIVERY_SETTINGS: PublicDeliverySettings = {
  enabled: { pickup: true, sdek_pvz: true, yandex_pvz: true, ozon_pvz: true, pochta: true },
  pochtaWidgetId: 62722,
};

const CUSTOMER_DELIVERY_METHODS: DeliveryMethod[] = ["pickup", "ozon_pvz"];

// Приводит ввод к российскому формату: 8… или 9… автоматически становятся +7…
function formatPhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("8")) d = "7" + d.slice(1);
  else if (d.startsWith("9")) d = "7" + d;
  d = d.slice(0, 11);
  if (!d) return "";
  let r = "+7";
  if (d.length > 1) r += " (" + d.slice(1, 4);
  if (d.length >= 4) r += ") " + d.slice(4, 7);
  if (d.length >= 7) r += "-" + d.slice(7, 9);
  if (d.length >= 9) r += "-" + d.slice(9, 11);
  return r;
}

const phoneDigits = (v: string) => v.replace(/\D/g, "").length;
const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export default function CheckoutPage() {
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore((s) => s.subtotal());
  const discountAmt = useCartStore((s) => s.discount());
  const total = useCartStore((s) => s.total());
  const promoCode = useCartStore((s) => s.promoCode);
  const promoDiscount = useCartStore((s) => s.promoDiscount);
  const promoProductIds = useCartStore((s) => s.promoProductIds);
  const setPromo = useCartStore((s) => s.setPromo);
  const removePromo = useCartStore((s) => s.removePromo);
  const referralCode = useCartStore((s) => s.referralCode);
  const referralDiscount = useCartStore((s) => s.referralDiscount);
  const bonusPointsToSpend = useCartStore((s) => s.bonusPointsToSpend);
  const setBonusPointsToSpend = useCartStore((s) => s.setBonusPointsToSpend);
  const user = useAuthStore((s) => s.user);
  const bonus = useBonusBalance(user?.id ?? null);
  const [bonusSkippedForUserId, setBonusSkippedForUserId] = useState<string | null>(null);

  const [delivery, setDelivery] = useState<DeliveryMethod>("pickup");
  const [pickupPointId, setPickupPointId] = useState<PickupPoint["id"] | null>(null);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoCheckError, setPromoCheckError] = useState("");
  const promoCartKey = items.map((item) => `${item.id}:${item.quantity}`).join("|");

  useEffect(() => {
    if (!promoCode) { setPromoChecking(false); return; }
    let cancelled = false;
    setPromoChecking(true);
    setPromoCheckError("");
    fetch("/api/loyalty/validate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "promo", code: promoCode, items: items.map((item) => ({ id: item.id, quantity: item.quantity })) }),
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (cancelled) return;
      if (!response.ok) {
        setPromoCheckError(data.error || "Не удалось проверить промокод");
        if (response.status === 400) removePromo();
        return;
      }
      setPromo(data.code, Number(data.discountPercent), data.productIds ?? null);
    }).catch(() => {
      if (!cancelled) setPromoCheckError("Не удалось проверить промокод. Попробуйте позже или уберите его из корзины.");
    }).finally(() => {
      if (!cancelled) setPromoChecking(false);
    });
    return () => { cancelled = true; };
    // Состав корзины представлен стабильным ключом; обновление области действия
    // промокода само по себе не должно повторно отправлять запрос.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoCode, promoCartKey, setPromo, removePromo]);

  const [form, setForm] = useState({
    name: "",
    surname: "",
    phone: "",
    email: "",
    country: "Россия",
    region: "",
    city: "",
    address: "",
    zip: "",
  });
  const [errors, setErrors] = useState<Partial<typeof form>>({});
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [marketingAccepted, setMarketingAccepted] = useState(false);
  const [showPochtaMap, setShowPochtaMap] = useState(false);
  const [pochtaPoint, setPochtaPoint] = useState<PochtaPoint | null>(null);
  const [deliverySettings, setDeliverySettings] = useState<PublicDeliverySettings>(DEFAULT_DELIVERY_SETTINGS);
  const prefilledUserId = useRef<string | null>(null);

  // У авторизованного покупателя уже есть данные профиля. Подставляем их один раз,
  // но не блокируем поля — для конкретного заказа их можно свободно изменить.
  useEffect(() => {
    if (!user || prefilledUserId.current === user.id) return;

    const [firstName = "", ...lastNameParts] = user.name.trim().split(/\s+/);
    const surname = lastNameParts.join(" ");

    setForm((current) => ({
      ...current,
      name: current.name || firstName,
      surname: current.surname || surname,
      phone: current.phone || formatPhone(user.phone),
      email: current.email || user.email,
    }));
    prefilledUserId.current = user.id;
  }, [user?.id, user?.name, user?.phone, user?.email]);

  useEffect(() => {
    fetch("/api/delivery-settings", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (data?.enabled && typeof data.pochtaWidgetId === "number") {
          const settings = data as PublicDeliverySettings;
          setDeliverySettings(settings);
          setDelivery((current) =>
            CUSTOMER_DELIVERY_METHODS.includes(current) && settings.enabled[current]
              ? current
              : CUSTOMER_DELIVERY_METHODS
                .find((method) => settings.enabled[method]) ?? "pickup"
          );
        }
      })
      .catch(() => undefined);
  }, []);

  const promoDiscountAmount = calculatePromoDiscountAmount(items, promoDiscount, promoProductIds);
  const referralDiscountAmount = Math.round((subtotal * referralDiscount) / 100);
  const maxBonusPayment = Math.min(Math.floor(subtotal * 0.3), Math.max(0, subtotal - promoDiscountAmount - referralDiscountAmount));
  useEffect(() => {
    if (bonus.balance === null) return;
    const maximum = Math.min(maxBonusPayment, bonus.balance);
    if (bonusPointsToSpend > maximum) setBonusPointsToSpend(maximum);
  }, [bonus.balance, bonusPointsToSpend, maxBonusPayment, setBonusPointsToSpend]);
  const allowedBonusPayment = Math.min(bonusPointsToSpend, maxBonusPayment, bonus.balance ?? 0);
  const discountedSubtotal = Math.max(0, subtotal - promoDiscountAmount - referralDiscountAmount - allowedBonusPayment);
  const deliveryRestriction = delivery === "pickup" ? null : getDeliveryRestriction(form);
  const ozonPvzPrice = getOzonPvzDeliveryPrice();
  const newYearDeliveryActive = useNewYearDelivery();
  const isDeliveryPromo = promoCode === DELIVERY_PROMO.code;
  const promoFreeDelivery = isDeliveryPromo && isDeliveryPromoActive();

  const allDeliveryOptions: { id: DeliveryMethod; label: string; desc: string; price: number; days: string; isPvz: boolean }[] = [
    { id: "pickup", label: "Самовывоз", desc: "Казань или Столбище", price: 0, days: "после готовности заказа", isPvz: false },
    { id: "sdek_pvz", label: "СДЭК — Пункт выдачи", desc: "Укажите адрес удобного ПВЗ СДЭК", price: discountedSubtotal >= 3000 ? 0 : 300, days: "2–5 дней", isPvz: true },
    { id: "yandex_pvz", label: "Яндекс — Пункт выдачи", desc: "Укажите адрес удобного ПВЗ Яндекс", price: discountedSubtotal >= 3000 ? 0 : 300, days: "3–6 дней", isPvz: true },
    { id: "ozon_pvz", label: "Ozon — Пункт выдачи", desc: "Укажите адрес удобного ПВЗ Ozon", price: promoFreeDelivery || discountedSubtotal >= 3000 ? 0 : ozonPvzPrice, days: "3–7 дней", isPvz: true },
    { id: "pochta", label: "Почта России", desc: "В доступные регионы России", price: discountedSubtotal >= 3000 ? 0 : 250, days: "5–14 дней", isPvz: false },
  ];
  // Покупателям сейчас доступны только самовывоз и доставка в ПВЗ Ozon.
  // Старые способы сохраняем в типах и обработчиках для истории прежних заказов.
  const deliveryOptions = allDeliveryOptions.filter(
    (option) => CUSTOMER_DELIVERY_METHODS.includes(option.id) && deliverySettings.enabled[option.id]
  );

  const selectedDelivery = deliveryOptions.find((d) => d.id === delivery) ?? allDeliveryOptions[0];
  const deliveryPriceKopecks = delivery === "pochta"
    ? (discountedSubtotal >= 3000 ? 0 : pochtaPoint?.deliveryPriceKopecks)
    : selectedDelivery.price * 100;
  const deliveryPrice = (deliveryPriceKopecks ?? 0) / 100;
  const showNewYearDelivery = newYearDeliveryActive && deliveryOptions.some((option) => option.id === "ozon_pvz");
  const appliesNewYearRate = showNewYearDelivery && delivery === "ozon_pvz" && deliveryPrice > 0;
  const formatPrice = (price: number) => price.toLocaleString("ru-RU", {
    minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const finalTotal = Math.max(0, total - allowedBonusPayment) + deliveryPrice;

  const remainingFields: { id: string; label: string }[] = [];
  if (!form.name.trim()) remainingFields.push({ id: "name", label: "имя" });
  if (!form.surname.trim()) remainingFields.push({ id: "surname", label: "фамилию" });
  if (phoneDigits(form.phone) !== 11) remainingFields.push({ id: "phone", label: "телефон полностью" });
  if (!isValidEmail(form.email)) remainingFields.push({ id: "email", label: "корректный email" });
  if (delivery === "pickup") {
    if (!pickupPointId) remainingFields.push({ id: "pickup-address", label: "адрес самовывоза" });
  } else {
    if (!form.country.trim()) remainingFields.push({ id: "country", label: "страну доставки" });
    if (delivery === "pochta") {
      if (!pochtaPoint || !form.city.trim() || !form.address.trim()) {
        remainingFields.push({ id: "pochta-point", label: "отделение Почты России" });
      } else if (deliveryPriceKopecks === undefined) {
        remainingFields.push({ id: "pochta-point", label: "отделение с рассчитанной стоимостью доставки" });
      }
    } else {
      if (!form.region.trim()) remainingFields.push({ id: "region", label: "регион" });
      if (!form.city.trim()) remainingFields.push({ id: "city", label: "город" });
      if (!form.address.trim()) remainingFields.push({ id: "address", label: "адрес пункта выдачи" });
    }
    if (deliveryRestriction) {
      remainingFields.push({ id: "delivery-restriction", label: "доступный адрес доставки" });
    }
  }
  if (!agreeTerms) remainingFields.push({ id: "agree-terms", label: "согласие с условиями заказа" });
  if (user && bonus.loading) remainingFields.push({ id: "bonus-loading", label: "загрузку баланса бонусов" });
  if (user && bonus.error && bonusSkippedForUserId !== user.id) remainingFields.push({ id: "bonus-error", label: "баланс бонусов или продолжение без них" });
  if (promoCode && (promoChecking || promoCheckError)) remainingFields.push({ id: "promo-check", label: "проверку промокода" });
  const canProceedToPayment = remainingFields.length === 0;

  const validate = () => {
    const e: Partial<typeof form> = {};
    if (!form.name.trim()) e.name = "Введите имя";
    if (!form.surname.trim()) e.surname = "Введите фамилию";
    if (phoneDigits(form.phone) !== 11) e.phone = "Введите номер полностью: +7 и 10 цифр";
    if (!isValidEmail(form.email)) e.email = "Проверьте email — похоже, есть опечатка";
    if (delivery !== "pickup" && !form.country.trim()) e.country = "Укажите страну доставки";
    if (delivery !== "pickup" && delivery !== "pochta" && !form.region.trim()) e.region = "Укажите регион, область или республику";
    if (delivery !== "pickup" && !form.city.trim()) e.city = "Введите город";
    if (selectedDelivery.isPvz && !form.address.trim()) e.address = "Введите адрес пункта выдачи";
    if (delivery === "pochta" && (!pochtaPoint || !form.address.trim() || deliveryPriceKopecks === undefined)) e.address = "Выберите отделение Почты России на карте";
    setErrors(e);
    return Object.keys(e).length === 0 && canProceedToPayment;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    if (!agreeTerms) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const session = supabase ? await supabase.auth.getSession() : null;
      const response = await fetch("/api/ozon/create-order", {
        method: "POST",
        headers: { "content-type": "application/json", ...(session?.data.session?.access_token ? { authorization: `Bearer ${session.data.session.access_token}` } : {}) },
        body: JSON.stringify({
          items: items.map((item) => ({ id: item.id, quantity: item.quantity })),
          customer: {
            name: form.name,
            surname: form.surname,
            phone: form.phone,
            email: form.email,
          },
          delivery: delivery === "pickup" ? { method: delivery, pickupPointId } : {
            method: delivery,
            country: form.country,
            region: form.region,
            city: form.city,
            address: form.address,
            zip: form.zip,
            ...(delivery === "pochta" && pochtaPoint ? {
              priceKopecks: deliveryPriceKopecks,
              pointId: pochtaPoint.id,
              deliveryDescription: pochtaPoint.deliveryDescription,
            } : {}),
          },
          promoCode: isDeliveryPromo && delivery !== "ozon_pvz" ? "" : promoCode,
          referralCode,
          bonusPointsToSpend: allowedBonusPayment,
          comment,
          userId: user?.id,
          agreementAccepted: true,
          marketingAccepted,
        }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.payLink !== "string") {
        throw new Error(data.error || "Не удалось открыть оплату");
      }
      window.location.assign(data.payLink);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Не удалось открыть оплату Ozon. Попробуйте ещё раз.");
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <>
        <Header />
        <main className="min-h-screen flex flex-col items-center justify-center py-24 px-4">
          <div className="text-center">
            <div className="text-7xl mb-6">🛒</div>
            <h1 className="text-2xl font-bold mb-4">Корзина пуста</h1>
            <Link href="/catalog" className="inline-block bg-[#E8845A] text-white font-semibold px-8 py-3.5 rounded-full hover:bg-[#d4703f] transition-all">
              В каталог →
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  // Функция-рендер (НЕ компонент) — чтобы поле не пересоздавалось при каждом нажатии
  // и курсор не слетал. Вызывается как {renderField({...})}, а не <Field/>.
  const renderField = ({ label, name, type = "text", placeholder }: { label: string; name: keyof typeof form; type?: string; placeholder?: string }) => (
    <div>
      <label htmlFor={name} className="block text-xs font-semibold text-[#6b6b6b] mb-1.5 uppercase tracking-wide">{label}</label>
      <input
        id={name}
        type={type}
        value={form[name]}
        onChange={(e) => { const val = name === "phone" ? formatPhone(e.target.value) : e.target.value; setForm((f) => ({ ...f, [name]: val })); setErrors((err) => ({ ...err, [name]: "" })); }}
        placeholder={placeholder}
        className={`w-full px-4 py-3 rounded-2xl border text-sm outline-none transition-colors ${errors[name] ? "border-red-300 bg-red-50" : "border-[#f0e8e0] focus:border-[#E8845A]"}`}
      />
      {errors[name] && <p className="text-xs text-red-400 mt-1">{errors[name]}</p>}
    </div>
  );

  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#fdfcfb]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="mb-8">
            <nav className="flex items-center gap-2 text-sm text-[#aaa] mb-4">
              <Link href="/" className="hover:text-[#E8845A]">Главная</Link>
              <span>/</span>
              <Link href="/cart" className="hover:text-[#E8845A]">Корзина</Link>
              <span>/</span>
              <span className="text-[#1a1a1a]">Оформление</span>
            </nav>
            <h1 className="text-3xl font-bold">Оформление заказа</h1>
          </div>

          <div className="grid lg:grid-cols-3 gap-8">
            {/* Форма — левая часть */}
            <div className="min-w-0 lg:col-span-2 space-y-6">

              {/* Контактные данные */}
              <div className="bg-white rounded-3xl border border-[#f0e8e0] p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-full bg-[#E8845A] text-white text-xs font-bold flex items-center justify-center">1</div>
                  <h2 className="font-bold text-base">Контактные данные</h2>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  {renderField({ label: "Имя", name: "name", placeholder: "Имя" })}
                  {renderField({ label: "Фамилия", name: "surname", placeholder: "Фамилия" })}
                  <div>
                    {renderField({ label: "Телефон", name: "phone", type: "tel", placeholder: "+7 (___) ___-__-__" })}
                    <p className="text-xs text-[#aaa] mt-1">Укажите номер, который привязан к вашему Ozon-аккаунту.</p>
                  </div>
                  {renderField({ label: "Email", name: "email", type: "email", placeholder: "на него придёт чек и уведомление" })}
                </div>
              </div>

              {/* Доставка */}
              <div className="bg-white rounded-3xl border border-[#f0e8e0] p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-full bg-[#E8845A] text-white text-xs font-bold flex items-center justify-center">2</div>
                  <h2 className="font-bold text-base flex items-center gap-2"><MapPin size={16} className="text-[#E8845A]" /> Способ доставки</h2>
                </div>
                <ShippingDelayNotice className="mb-5" />
                <div className="space-y-3 mb-5">
                  {deliveryOptions.map((opt) => (
                    <label
                      key={opt.id}
                      data-new-year-option={showNewYearDelivery && opt.id === "ozon_pvz" ? (delivery === opt.id ? "selected" : "available") : undefined}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 cursor-pointer transition-all ${delivery === opt.id ? "border-[#E8845A] bg-[#fff8f5]" : "border-[#f0e8e0] hover:border-[#f5c9b0]"}`}
                    >
                      <input type="radio" name="delivery" value={opt.id} checked={delivery === opt.id} onChange={() => setDelivery(opt.id)} className="mt-0.5 accent-[#E8845A]" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="font-semibold text-sm">{opt.label}</p>
                          <span className={`text-sm font-bold ${opt.id === "pochta" ? (delivery === "pochta" && deliveryPriceKopecks === 0 ? "text-green-600" : "text-[#1a1a1a]") : (opt.price === 0 ? "text-green-600" : "text-[#1a1a1a]")}`}>
                            {opt.id === "pochta"
                              ? (delivery !== "pochta" || !pochtaPoint ? "По тарифу Почты России" : deliveryPriceKopecks === 0 ? "Бесплатно" : `${formatPrice(deliveryPrice)} ₽`)
                              : (opt.price === 0 ? "Бесплатно" : `${opt.price} ₽`)}
                          </span>
                        </div>
                        <p className="text-xs text-[#aaa] mt-0.5">{opt.desc} · {opt.days}</p>
                        {showNewYearDelivery && opt.id === "ozon_pvz" && <NewYearDeliveryDeadline />}
                      </div>
                    </label>
                  ))}
                </div>

                {discountedSubtotal < 3000 && delivery !== "pickup" && !(promoFreeDelivery && delivery === "ozon_pvz") && (
                  <div className="bg-[#fff8f5] border border-[#f5d5c0] rounded-2xl p-4 mb-5 text-sm text-[#8b4513]">
                    🎁 До бесплатной доставки не хватает <strong>{(3000 - discountedSubtotal).toLocaleString("ru-RU")} ₽</strong>
                  </div>
                )}

                {delivery !== "pickup" && (
                  <div className="mb-5">
                    {renderField({ label: "Страна доставки", name: "country", placeholder: "Россия" })}
                    <p className="text-xs text-[#aaa] mt-1">Стандартная доставка доступна по России, кроме Калининградской области.</p>
                  </div>
                )}

                {delivery === "pickup" ? (
                  <fieldset disabled={submitting}>
                    <legend className="mb-2 text-sm font-semibold">Выберите адрес самовывоза</legend>
                    <div className="space-y-2">
                      {PICKUP_POINTS.map((point, index) => (
                        <label key={point.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[#f0e8e0] px-3 py-2.5 text-sm has-checked:border-[#E8845A] has-checked:bg-[#fff8f5] hover:border-[#f5c9b0]">
                          <input
                            id={index === 0 ? "pickup-address" : undefined}
                            type="radio"
                            name="pickup-address"
                            value={point.id}
                            checked={pickupPointId === point.id}
                            onChange={() => setPickupPointId(point.id)}
                            className="peer sr-only"
                          />
                          <span className="grid size-5 shrink-0 place-items-center rounded border border-[#bcaea4] text-transparent peer-checked:border-[#ad4f2c] peer-checked:bg-[#ad4f2c] peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#ad4f2c]">
                            <Check size={14} aria-hidden="true" />
                          </span>
                          {pickupPointAddress(point)}
                        </label>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-[#6b6b6b]">Когда заказ будет готов, мы сообщим, что его можно забрать.</p>
                  </fieldset>
                ) : delivery === "pochta" ? (
                  <div>
                    <label className="block text-sm font-medium text-[#1a1a1a] mb-1.5">Отделение Почты России</label>
                    {pochtaPoint ? (
                      <div className="flex items-start justify-between gap-3 bg-[#f0f8f4] border border-[#c8e6d4] rounded-2xl px-4 py-3">
                        <div className="text-sm">
                          <p className="font-semibold text-[#1a7a4a]">📍 {pochtaPoint.index && `${pochtaPoint.index}, `}{pochtaPoint.address}</p>
                          <p className="text-xs text-[#6b6b6b] mt-0.5">
                            {pochtaPoint.name} · {deliveryPriceKopecks === undefined ? "Стоимость уточняется" : deliveryPriceKopecks === 0 ? "Бесплатно" : `Доставка: ${formatPrice(deliveryPrice)} ₽`}
                            {pochtaPoint.deliveryDescription ? ` · ${pochtaPoint.deliveryDescription}` : ""}
                          </p>
                        </div>
                        <button id="pochta-point" type="button" onClick={() => setShowPochtaMap(true)} className="text-xs text-[#E8845A] font-semibold hover:underline whitespace-nowrap">
                          Изменить
                        </button>
                      </div>
                    ) : (
                      <button
                        id="pochta-point"
                        type="button"
                        onClick={() => setShowPochtaMap(true)}
                        className={`w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed font-semibold text-sm transition-all ${
                          errors.address ? "border-red-300 text-red-400 bg-red-50" : "border-[#E8845A] text-[#E8845A] hover:bg-[#fff8f5]"
                        }`}
                      >
                        <MapPin size={16} /> Выбрать отделение на карте
                      </button>
                    )}
                    {errors.address && !pochtaPoint && <p className="text-xs text-red-400 mt-1">{errors.address}</p>}
                    <p className="text-xs text-[#aaa] mt-2">
                      {discountedSubtotal >= 3000
                        ? "Доставка бесплатна при заказе от 3 000 ₽."
                        : "Стоимость доставки будет рассчитана Почтой России при выборе отделения."}
                    </p>
                  </div>
                ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {(delivery === "ozon_pvz" || delivery === "sdek_pvz" || delivery === "yandex_pvz") && (
                    <div>
                      {renderField({ label: "Регион / область / республика", name: "region", placeholder: "Например: Самарская область" })}
                      <p className="text-xs text-[#aaa] mt-1">Укажите область или республику — это помогает рассчитать доставку верно.</p>
                    </div>
                  )}
                  {renderField({ label: "Город", name: "city", placeholder: "Казань" })}
                  {renderField({ label: "Индекс (необязательно)", name: "zip", placeholder: "123456" })}
                  {selectedDelivery.isPvz && (
                    <div className="sm:col-span-2">
                      {renderField({
                        label: "Адрес пункта выдачи",
                        name: "address",
                        placeholder: "Например: ул. Ленина, 5 — ПВЗ на первом этаже",
                      })}
                      <p className="text-xs text-[#aaa] mt-1">
                        Найдите ближайший ПВЗ на сайте службы доставки и введите его адрес
                      </p>
                      {delivery === "ozon_pvz" && (
                        <div className="mt-3 rounded-xl border border-[#cddfff] bg-[#f4f8ff] px-3 py-2.5 text-xs leading-relaxed text-[#61779e]">
                          После отправки посылка появится в вашем личном кабинете Ozon — там вы сможете отслеживать её самостоятельно.
                        </div>
                      )}
                    </div>
                  )}

                </div>
                )}
                {deliveryRestriction && (
                  <div id="delivery-restriction" tabIndex={-1} role="alert" className="mt-4 rounded-2xl border border-[#f5d5c0] bg-[#fff8f5] p-4 text-sm leading-relaxed text-[#8b4513]">
                    Нам очень жаль, но пока мы не можем оформить доставку {deliveryRestriction === "kaliningrad" ? "в Калининградскую область" : "за пределы России"} прямо на сайте. Если вы готовы рассмотреть доставку за дополнительную плату, напишите нам на{" "}
                    <a href={`mailto:${DELIVERY_CONTACT_EMAIL}`} className="font-semibold underline">{DELIVERY_CONTACT_EMAIL}</a>. Мы проверим возможность отправки, заранее сообщим стоимость и согласуем условия с вами.
                  </div>
                )}
              </div>

              {/* Оплата */}
              <div className="bg-white rounded-3xl border border-[#f0e8e0] p-6">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 rounded-full bg-[#E8845A] text-white text-xs font-bold flex items-center justify-center">3</div>
                  <h2 className="font-bold text-base flex items-center gap-2"><CreditCard size={16} className="text-[#E8845A]" /> Способ оплаты</h2>
                </div>
                <div className="flex items-start gap-4 p-4 rounded-2xl border-2 border-[#E8845A] bg-[#fff8f5]">
                  <span className="text-2xl" aria-hidden="true">🔒</span>
                  <div>
                    <p className="font-semibold text-sm">Безопасная оплата через Ozon Pay</p>
                    <p className="text-xs text-[#777] mt-1 leading-relaxed">
                      После нажатия кнопки откроется защищённая форма Ozon. В рабочем режиме там можно выбрать СБП, банковскую или Ozon Карту. В тестовом режиме доступна тестовая карта.
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex items-center gap-3 flex-wrap">
                  <span className="text-xs text-[#aaa]">Принимаем к оплате:</span>
                  <PaymentLogos />
                </div>
              </div>

              {/* Комментарий */}
              <div className="bg-white rounded-3xl border border-[#f0e8e0] p-6">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-7 h-7 rounded-full bg-[#f0e8e0] text-[#6b6b6b] text-xs font-bold flex items-center justify-center">4</div>
                  <h2 className="font-bold text-base flex items-center gap-2"><MessageSquare size={16} className="text-[#aaa]" /> Комментарий к заказу</h2>
                  <span className="text-xs text-[#aaa]">необязательно</span>
                </div>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Пожелания по доставке, уточнения к заказу..."
                  rows={3}
                  className="w-full px-4 py-3 rounded-2xl border border-[#f0e8e0] text-sm outline-none focus:border-[#E8845A] transition-colors resize-none"
                />
              </div>
            </div>

            {/* Правая часть — итог */}
            <div className="min-w-0 lg:col-span-1">
              <div className="bg-white rounded-3xl border border-[#f0e8e0] p-6 sticky top-24">
                <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
                  <Package size={18} className="text-[#E8845A]" />
                  Ваш заказ
                </h2>

                {/* Список товаров */}
                <div className="space-y-3 mb-5">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3">
                      <div className="w-16 h-10 bg-[#fdf8f5] rounded-xl overflow-hidden flex-shrink-0">
                        <img
                          src={productImagePaths(productIdFromCartId(item.id), 1)[0] || item.image}
                          alt={item.name}
                          className="w-full h-full object-cover"
                          onError={(event) => { event.currentTarget.style.display = "none"; }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium line-clamp-2 leading-snug">{item.name}</p>
                        {showsSupplementDisclaimer(item.id, item.category) && (
                          <p className="mt-0.5 text-[9px] leading-snug text-[#9a918c]">БАД. Не является лекарственным средством.</p>
                        )}
                        <p className="text-xs text-[#aaa]">{item.quantity} шт.</p>
                      </div>
                      <p className="text-sm font-bold flex-shrink-0">{(item.price * item.quantity).toLocaleString("ru-RU")} ₽</p>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[#f0e8e0] pt-4 space-y-2 mb-5">
                  <div className="flex justify-between text-sm">
                    <span className="text-[#6b6b6b]">Товары</span>
                    <span>{subtotal.toLocaleString("ru-RU")} ₽</span>
                  </div>
                  {promoCode && promoDiscountAmount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-green-600">Промокод {promoCode} ({promoDiscount}%)</span>
                      <span className="text-green-600 font-semibold">−{promoDiscountAmount.toLocaleString("ru-RU")} ₽</span>
                    </div>
                  )}
                  {(promoChecking || promoCheckError) && (
                    <div id="promo-check" className="rounded-xl bg-[#fff8f5] px-3 py-2 text-xs text-[#8b4513]">
                      {promoChecking ? "Проверяем условия промокода…" : promoCheckError}
                      {promoCheckError && promoCode && <button type="button" onClick={() => { removePromo(); setPromoCheckError(""); }} className="ml-2 font-semibold underline">Убрать промокод</button>}
                    </div>
                  )}
                  {referralCode && referralDiscountAmount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-[#E8845A]">Реферальный код {referralCode} ({referralDiscount}%)</span>
                      <span className="text-[#E8845A] font-semibold">−{referralDiscountAmount.toLocaleString("ru-RU")} ₽</span>
                    </div>
                  )}
                  {allowedBonusPayment > 0 && (
                    <div className="flex justify-between text-sm"><span className="text-[#E8845A]">Бонусы</span><span className="text-[#E8845A] font-semibold">−{allowedBonusPayment.toLocaleString("ru-RU")} ₽</span></div>
                  )}
                  {!appliesNewYearRate && (
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="text-[#6b6b6b]">
                        {promoFreeDelivery && delivery === "ozon_pvz" ? `Доставка по промокоду ${promoCode}` : "Доставка"}
                      </span>
                      <span className={deliveryPriceKopecks === 0 ? "text-green-600 font-semibold" : ""}>
                        {delivery === "pochta" && deliveryPriceKopecks === undefined
                          ? "Выберите отделение"
                          : deliveryPriceKopecks === 0 ? "Бесплатно" : `${formatPrice(deliveryPrice)} ₽`}
                      </span>
                    </div>
                  )}
                  {showNewYearDelivery && <NewYearDeliveryNotice />}
                </div>

                <div className="border-t border-[#f0e8e0] pt-4 mb-6">
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold text-lg">Итого</span>
                    <span className="font-bold text-2xl text-[#E8845A]">{finalTotal.toLocaleString("ru-RU")} ₽</span>
                  </div>
                </div>

                {user ? (
                  <div className="mb-5 rounded-2xl bg-[#fff8f5] border border-[#f5d5c0] p-4">
                    <div className="flex justify-between gap-3 mb-2"><span className="text-sm font-semibold">Оплатить бонусами</span><span className="text-xs text-[#8b4513]">{bonus.loading ? "Проверяем баланс…" : bonus.error ? "Баланс недоступен" : `Доступно: ${bonus.balance?.toLocaleString("ru-RU") ?? 0}`}</span></div>
                    {bonus.error ? (
                      <div role="alert" className="text-sm text-[#8b4513]">
                        <p>{bonus.error}. Мы не спишем бонусы без проверки баланса.</p>
                        <div className="mt-2 flex flex-wrap gap-3">
                          <button type="button" onClick={() => { setBonusSkippedForUserId(null); bonus.refresh(); }} className="font-semibold underline">Повторить проверку</button>
                          <button type="button" onClick={() => { setBonusPointsToSpend(0); setBonusSkippedForUserId(user.id); }} className="font-semibold underline">Продолжить без бонусов</button>
                        </div>
                      </div>
                    ) : (
                      <input type="number" min="0" max={Math.min(bonus.balance ?? 0, maxBonusPayment)} disabled={bonus.loading || bonus.balance === null || bonus.balance === 0} value={bonusPointsToSpend || ""} onChange={(e) => setBonusPointsToSpend(Math.min(Math.max(0, Number(e.target.value || 0)), bonus.balance ?? 0, maxBonusPayment))} placeholder="0" className="w-full bg-white px-3 py-2.5 rounded-xl border border-[#f0e8e0] text-sm outline-none focus:border-[#E8845A] disabled:opacity-60" />
                    )}
                    <p className="text-xs text-[#8b6b5d] mt-2">1 бонус = 1 ₽. Бонусами можно оплатить до 30% стоимости товаров.</p>
                  </div>
                ) : (
                  <p className="mb-5 text-xs text-[#8b6b5d] bg-[#fff8f5] rounded-xl p-3">Войдите в личный кабинет, чтобы оплатить часть заказа бонусами.</p>
                )}

                {/* Чекбоксы */}
                <div className="space-y-3 mb-5">
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      id="agree-terms"
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="mt-0.5 flex-shrink-0 w-4 h-4 accent-[#E8845A] cursor-pointer"
                    />
                    <span className="text-xs text-[#555] leading-relaxed">
                      Оформляя заказ, я принимаю{" "}
                      <a href="/oferta" target="_blank" className="underline text-[#E8845A] hover:text-[#d4703f]">Публичную оферту</a>,{" "}
                      <a href="/privacy" target="_blank" className="underline text-[#E8845A] hover:text-[#d4703f]">Политику конфиденциальности</a>{" "}
                      и даю{" "}
                      <a href="/soglasie" target="_blank" className="underline text-[#E8845A] hover:text-[#d4703f]">согласие на обработку персональных данных</a>{" "}
                      в целях выполнения заказа.
                    </span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={marketingAccepted}
                      onChange={(e) => setMarketingAccepted(e.target.checked)}
                      className="mt-0.5 flex-shrink-0 w-4 h-4 accent-[#E8845A] cursor-pointer"
                    />
                    <span className="text-xs text-[#555] leading-relaxed">
                      Я хочу получать акции, новинки и полезные материалы «взБАДрись» и даю{" "}
                      <a href="/soglasie-na-reklamnuyu-rassylku.html" target="_blank" rel="noreferrer" className="underline text-[#E8845A] hover:text-[#d4703f]">согласие на рекламную рассылку</a>. Отказаться можно в любое время.
                    </span>
                  </label>
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={submitting || !canProceedToPayment}
                  aria-describedby={!canProceedToPayment ? "checkout-readiness" : undefined}
                  className={`new-year-snow-cap w-full font-bold py-4 rounded-full text-base transition-all flex items-center justify-center gap-2 ${
                    submitting || !canProceedToPayment
                      ? "bg-[#f5c9b0] text-[#7a4a36] cursor-not-allowed"
                      : "bg-[#E8845A] text-white hover:bg-[#d4703f] hover:-translate-y-0.5 hover:shadow-lg"
                  }`}
                >
                  {submitting ? (
                    <span className="animate-pulse">Оформляем...</span>
                  ) : (
                    <>Оплатить заказ {formatPrice(finalTotal)} ₽</>
                  )}
                </button>

                {remainingFields.length > 0 && (
                  <div id="checkout-readiness" role="status" aria-live="polite" className="mt-3 rounded-2xl border border-[#f5d5c0] bg-[#fff8f5] p-3 text-sm text-[#8b4513]">
                    <p className="font-semibold mb-1.5">Чтобы перейти к оплате, проверьте:</p>
                    <ul className="flex flex-wrap gap-x-3 gap-y-1">
                      {remainingFields.map((field) => (
                        <li key={field.id}>
                          <a
                            href={`#${field.id}`}
                            onClick={(event) => {
                              const target = document.getElementById(field.id);
                              if (target) {
                                event.preventDefault();
                                target.focus();
                              }
                            }}
                            className="underline underline-offset-2 hover:text-[#a9572d]"
                          >
                            {field.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {submitError && (
                  <p role="alert" className="mt-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">
                    {submitError}
                  </p>
                )}

                <p className="text-xs text-center text-[#aaa] mt-3">
                  Нажимая кнопку, вы подтверждаете ознакомление с условиями оферты и согласие на обработку персональных данных.
                </p>

                <div className="mt-4 space-y-1.5">
                  {["Безопасная оплата — Ozon Pay", "Электронный чек на email (54-ФЗ)", "Документы на все товары"].map((t, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-[#6b6b6b]">
                      <Check size={12} className="text-[#E8845A] flex-shrink-0" />
                      {t}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />

      {showPochtaMap && (
                      <PochtaWidget
                        widgetId={deliverySettings.pochtaWidgetId}
          onSelect={(p) => {
            setPochtaPoint(p);
            setForm((f) => ({ ...f, region: p.region || f.region, city: p.city || f.city, address: p.address, zip: p.index || f.zip }));
            setErrors((e) => ({ ...e, address: undefined }));
            setShowPochtaMap(false);
          }}
          onClose={() => setShowPochtaMap(false)}
        />
      )}
    </>
  );
}
