import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";

import type { Product } from "@/lib/products";
import { productIdFromCartId, stickPackCartId } from "@/lib/cartProductId";
import { buildBundleOrderLines, getBundleComponents, resolveBundleComponents } from "@/lib/bundle";
import {
  CURRENCY_CODE,
  createOrderSignature,
  createPaymentReturnToken,
  getOzonConfig,
  postToOzon,
} from "@/lib/ozonAcquiring";
import { findReferralOwner, getAuthenticatedUser, getBonusBalance, normalizeCode, ORDER_LEDGER_PRODUCT_ID, REFERRAL_DISCOUNT_PERCENT } from "@/lib/loyalty";
import { getServerSupabase } from "@/lib/supabaseServer";
import { getDeliverySettings } from "@/lib/deliverySettings";
import { getDeliveryRestriction, getDeliveryRestrictionMessage, getOzonPvzDeliveryPrice } from "@/lib/deliveryPricing";
import { resolvePickupPoint } from "@/lib/pickupPoints";
import { getFiscalProductName } from "@/lib/fiscalProductNames";
import { rateLimit } from "@/lib/rateLimit";
import { promoEligibleSubtotal as calculatePromoEligibleSubtotal } from "@/lib/promoRules";
import { DELIVERY_PROMO, isDeliveryPromoActive } from "@/lib/deliveryPromo";
import { PAYMENT_LINK_DURATION_MS } from "@/lib/orderPayment";

export const runtime = "nodejs";

type DeliveryMethod = "pickup" | "sdek_pvz" | "yandex_pvz" | "ozon_pvz" | "pochta";

interface CreateOrderBody {
  items?: { id?: string; quantity?: number }[];
  customer?: { name?: string; surname?: string; phone?: string; email?: string };
  delivery?: {
    method?: DeliveryMethod;
    country?: string;
    region?: string;
    city?: string;
    address?: string;
    zip?: string;
    priceKopecks?: number;
    pickupPointId?: string;
    pointId?: string;
    deliveryDescription?: string;
  };
  promoCode?: string;
  referralCode?: string;
  bonusPointsToSpend?: number;
  comment?: string;
  userId?: string;
  agreementAccepted?: boolean;
  marketingAccepted?: boolean;
}

interface OzonCreateOrderResponse {
  order?: { id?: string; payLink?: string; isTestMode?: boolean; status?: string };
}

const DELIVERY_PRICES: Record<DeliveryMethod, number> = {
  pickup: 0,
  sdek_pvz: 300,
  yandex_pvz: 300,
  ozon_pvz: 250,
  pochta: 250,
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

function resolveProductPrice(product: Product, cartId: string): { price: number; stockAmount: number; label?: string } {
  if (product.stickPacks?.length) {
    const option = product.stickPacks.find((pack) => stickPackCartId(product.id, pack.sticks) === cartId);
    if (!option || !Number.isSafeInteger(option.sticks) || option.sticks < 1 ||
        !Number.isSafeInteger(option.price) || option.price < 1) {
      throw new Error(`Выберите набор для товара «${product.name}»`);
    }
    return { price: option.price, stockAmount: option.sticks, label: `${option.sticks} стиков` };
  }
  if (cartId.endsWith("sticks") && cartId !== product.id) {
    throw new Error(`Не найдена фасовка товара ${product.name}`);
  }
  const match = cartId.match(/^(.+)-(\d+)g$/);
  if (!match) return { price: product.price, stockAmount: 1 };
  const grams = Number(match[2]);
  const variant = product.weightVariants?.find((item) => item.grams === grams);
  if (!variant) throw new Error(`Не найдена фасовка товара ${product.name}`);
  return { price: variant.price, stockAmount: grams, label: grams === 1000 ? "1 кг" : `${grams} г` };
}

function distributeProductTotal(
  units: { extId: string; name: string; needMark: boolean; grossKopecks: number }[],
  targetKopecks: number
) {
  const grossTotal = units.reduce((sum, item) => sum + item.grossKopecks, 0);
  let allocated = 0;
  return units.map((item, index) => {
    const value = index === units.length - 1
      ? targetKopecks - allocated
      : Math.floor((item.grossKopecks / grossTotal) * targetKopecks);
    allocated += value;
    return { ...item, value };
  });
}

export async function POST(request: NextRequest) {
  const limit = rateLimit(request, "create-order", 10, 10 * 60 * 1000);
  if (!limit.allowed) return NextResponse.json({ error: "Слишком много попыток оформления. Подождите несколько минут" }, { status: 429, headers: { "retry-after": String(limit.retryAfter) } });
  const db = getServerSupabase();
  if (!db) return NextResponse.json({ error: "База данных не настроена" }, { status: 503 });

  let body: CreateOrderBody;
  try {
    body = await request.json();
  } catch {
    return badRequest("Некорректные данные заказа");
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
  const authUser = await getAuthenticatedUser(db, token);

  const customer = body.customer;
  const delivery = body.delivery;
  if (!body.agreementAccepted) return badRequest("Необходимо принять условия оферты");
  if (!customer?.name?.trim() || !customer.surname?.trim()) return badRequest("Укажите имя и фамилию");
  if ((customer.phone || "").replace(/\D/g, "").length !== 11) return badRequest("Проверьте номер телефона");
  if (!emailPattern.test(customer.email?.trim() || "")) return badRequest("Проверьте email");
  if (!delivery?.method || !(delivery.method in DELIVERY_PRICES)) return badRequest("Выберите способ доставки");
  const requestedDeliveryMethod = delivery.method;
  const deliveryMethod: DeliveryMethod = requestedDeliveryMethod;
  const pickupPoint = deliveryMethod === "pickup" ? resolvePickupPoint(delivery) : undefined;
  if (deliveryMethod === "pickup" && !pickupPoint) return badRequest("Выберите адрес самовывоза");
  const deliveryRegion = pickupPoint ? "" : delivery.region?.trim() || "";
  const deliveryCity = pickupPoint?.city ?? (delivery.city?.trim() || "");
  const deliveryAddress = pickupPoint?.address ?? (delivery.address?.trim() || "");
  if (deliveryMethod !== "pickup" && !delivery.country?.trim()) {
    return badRequest("Укажите страну доставки");
  }
  const restriction = deliveryMethod === "pickup" ? null : getDeliveryRestriction({
    country: delivery.country,
    region: deliveryRegion,
    city: deliveryCity,
  });
  if (restriction) return badRequest(getDeliveryRestrictionMessage(restriction));
  const deliverySettings = await getDeliverySettings();
  if (!deliverySettings.enabled[deliveryMethod]) return badRequest("Этот способ доставки временно недоступен");
  if (requestedDeliveryMethod === "ozon_pvz" && !deliveryRegion) {
    return badRequest("Укажите регион, область или республику для ПВЗ Ozon");
  }
  if (deliveryMethod !== "pickup" && (!deliveryCity || !deliveryAddress)) {
    return badRequest("Укажите адрес доставки или ПВЗ");
  }

  const customerName = customer.name.trim();
  const customerSurname = customer.surname.trim();
  const customerPhone = customer.phone!;
  const customerEmail = customer.email!.trim().toLowerCase();

  const requestedItems = (body.items ?? []).filter(
    (item): item is { id: string; quantity: number } =>
      typeof item.id === "string" &&
      Number.isInteger(item.quantity) &&
      (item.quantity ?? 0) > 0 &&
      (item.quantity ?? 0) <= 50
  );
  if (requestedItems.length === 0 || requestedItems.length > 50) {
    return badRequest("Корзина пуста или содержит слишком много позиций");
  }

  const productIds = [...new Set(requestedItems.map((item) => productIdFromCartId(item.id)))];
  const { data: productRows, error: productError } = await db
    .from("products")
    .select("id, data")
    .in("id", productIds);
  if (productError) return NextResponse.json({ error: "Не удалось проверить товары" }, { status: 500 });

  const productMap = new Map(
    (productRows ?? []).map((row) => [row.id as string, row.data as Product])
  );
  const missingComponents = [...new Set([...productMap.values()]
    .flatMap(getBundleComponents).map((component) => component.productId))]
    .filter((id) => !productMap.has(id));
  if (missingComponents.length) {
    const { data: componentRows, error } = await db.from("products").select("id, data").in("id", missingComponents);
    if (error) return NextResponse.json({ error: "Не удалось проверить состав наборов" }, { status: 500 });
    for (const row of componentRows ?? []) productMap.set(String(row.id), row.data as Product);
  }
  const orderLines: {
    cartId: string;
    productId: string;
    name: string;
    fiscalName: string;
    needMark: boolean;
    quantity: number;
    unitPrice: number;
    stockAmount: number;
    category: string;
    hiddenInOrder?: boolean;
    displayUnitPrice?: number;
    bundleDisplayOnly?: boolean;
    bundleParentId?: string;
  }[] = [];
  const stockRequiredByProduct = new Map<string, number>();
  const requireStock = (id: string, amount: number) => {
    stockRequiredByProduct.set(id, (stockRequiredByProduct.get(id) ?? 0) + amount);
  };

  try {
    for (const item of requestedItems) {
      const productId = productIdFromCartId(item.id);
      const product = productMap.get(productId);
      if (!product) return badRequest("Один из товаров закончился. Обновите корзину");
      if (product.category !== "bads") return badRequest("Один из товаров больше недоступен. Удалите его из корзины");
      if (product.preview) return badRequest("Продажи этого товара ещё не открылись");
      if (getBundleComponents(product).length) {
        if (product.bundleEnabled !== true || item.id !== productId) {
          return badRequest("Набор временно недоступен. Обновите корзину");
        }
        const parts = resolveBundleComponents(product, productMap);
        if (!parts || parts.some(({ product: part }) => part.preview || !part.inStock || !Number.isSafeInteger(part.stockQty))) {
          return badRequest("Одного из товаров в наборе нет в наличии. Обновите корзину");
        }
        orderLines.push(...buildBundleOrderLines(product, parts, item.quantity,
          (part, name) => getFiscalProductName(part.id, name)));
        for (const part of parts) requireStock(part.product.id, part.quantity * part.stockPerUnit * item.quantity);
        continue;
      }
      if (!product.inStock || (product.stickPacks?.length && typeof product.stockQty !== "number")) {
        return badRequest("Один из товаров закончился. Обновите корзину");
      }
      const resolved = resolveProductPrice(product, item.id);
      const requiredStock = resolved.stockAmount * item.quantity;
      requireStock(productId, requiredStock);
      orderLines.push({
        cartId: item.id,
        productId,
        name: resolved.label ? `${product.name}, ${resolved.label}` : product.name,
        fiscalName: getFiscalProductName(productId, product.stickPacks?.length ? `${product.name}, ${resolved.label}` : product.name),
        needMark: product.category === "bads",
        quantity: item.quantity,
        unitPrice: resolved.price,
        stockAmount: requiredStock,
        category: product.category,
      });
    }
    for (const [productId, required] of stockRequiredByProduct) {
      const product = productMap.get(productId);
      if (!product?.inStock || (typeof product.stockQty === "number" && product.stockQty < required)) {
        return badRequest(`Недостаточно товара «${product?.name ?? productId}» в наличии`);
      }
    }
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Не удалось проверить фасовку товара");
  }

  const subtotalKopecks = orderLines.reduce((sum, item) => sum + Math.round(item.unitPrice * 100) * item.quantity, 0);
  const subtotal = subtotalKopecks / 100;
  const requestedPromoCode = normalizeCode(body.promoCode);
  const isDeliveryPromo = requestedPromoCode === DELIVERY_PROMO.code;
  const promoCode = isDeliveryPromo && deliveryMethod !== "ozon_pvz" ? "" : requestedPromoCode;
  const freeOzonDelivery = isDeliveryPromo && deliveryMethod === "ozon_pvz";
  if (freeOzonDelivery && !isDeliveryPromoActive()) {
    return badRequest("Промокод не найден или больше не действует");
  }
  const referralCode = normalizeCode(body.referralCode);
  let promoPercent = 0;
  let promoSubtotal = 0;
  let referralPercent = 0;
  let referrerId: string | null = null;
  if (promoCode && !freeOzonDelivery) {
    const { data: promo, error: promoError } = await db.from("promo_codes")
      .select("discount_percent, active, max_uses, usage_count, product_ids, expires_at").eq("code", promoCode).maybeSingle();
    const isExpired = promo?.expires_at && new Date(promo.expires_at).getTime() < Date.now();
    const isExhausted = promo?.max_uses != null && Number(promo.usage_count) >= Number(promo.max_uses);
    if (promoError || !promo || !promo.active || isExpired || isExhausted) {
      return badRequest("Промокод не найден или больше не действует");
    }
    const productIds = Array.isArray(promo.product_ids) ? promo.product_ids as string[] : null;
    promoSubtotal = calculatePromoEligibleSubtotal(requestedItems.map((item) => {
      const product = productMap.get(productIdFromCartId(item.id))!;
      return { id: item.id, quantity: item.quantity, price: resolveProductPrice(product, item.id).price };
    }), productIds);
    if (promoSubtotal <= 0) return badRequest("Промокод не действует на товары в корзине");
    promoPercent = Number(promo.discount_percent);
  }
  if (referralCode) {
    try {
      const owner = await findReferralOwner(db, referralCode);
      if (!owner) return badRequest("Реферальный код не найден");
      if (owner.id === authUser?.id) return badRequest("Нельзя применить собственный реферальный код");
      referrerId = owner.id;
      referralPercent = REFERRAL_DISCOUNT_PERCENT;
    } catch (error) {
      return badRequest(error instanceof Error ? error.message : "Не удалось проверить реферальный код");
    }
  }
  // Считаем и округляем скидки по отдельности — так сумма на оплате совпадает
  // с двумя строками в корзине покупателя.
  const percentageDiscount = Math.round((promoSubtotal * promoPercent) / 100)
    + Math.round((subtotal * referralPercent) / 100);
  const requestedBonusPoints = Math.max(0, Math.floor(Number(body.bonusPointsToSpend || 0)));
  let bonusSpent = 0;
  if (requestedBonusPoints) {
    if (!authUser) return badRequest("Войдите в личный кабинет, чтобы списать бонусы");
    const balance = await getBonusBalance(db, authUser.id, Number(authUser.user_metadata?.bonusPoints || 0));
    const maxBonus = Math.min(Math.floor(subtotal * 0.3), Math.max(0, subtotal - percentageDiscount));
    if (requestedBonusPoints > balance) return badRequest("Недостаточно бонусов");
    if (requestedBonusPoints > maxBonus) return badRequest(`Бонусами можно оплатить не более ${maxBonus} ₽`);
    bonusSpent = requestedBonusPoints;
  }
  const discount = percentageDiscount + bonusSpent;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const requestedPochtaPriceKopecks = Number(delivery.priceKopecks);
  if (deliveryMethod === "pochta" && discountedSubtotal < 3000 && (
    !Number.isInteger(requestedPochtaPriceKopecks)
    || requestedPochtaPriceKopecks < 0
    || requestedPochtaPriceKopecks > 100000
  )) {
    return badRequest("Выберите отделение Почты России, чтобы рассчитать доставку");
  }
  const deliveryPriceKopecks = freeOzonDelivery || discountedSubtotal >= 3000
    ? 0
    : deliveryMethod === "pochta"
      ? requestedPochtaPriceKopecks
      : (deliveryMethod === "ozon_pvz"
        ? getOzonPvzDeliveryPrice()
        : DELIVERY_PRICES[deliveryMethod]) * 100;
  const deliveryPrice = deliveryPriceKopecks / 100;
  const productsTotalKopecks = subtotalKopecks - discount * 100;
  const totalKopecks = productsTotalKopecks + deliveryPriceKopecks;

  const extId = `VZB-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8)}`.toUpperCase();
  const createdAt = Date.now();
  const expiresAt = new Date(createdAt + PAYMENT_LINK_DURATION_MS).toISOString();

  let config: ReturnType<typeof getOzonConfig>;
  try {
    config = getOzonConfig();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Ozon Acquiring не настроен" },
      { status: 503 }
    );
  }

  const paymentAlgorithm = "PAY_ALGO_SMS";
  const amountValue = String(totalKopecks);
  const requestSign = createOrderSignature({
    accessKey: config.accessKey,
    expiresAt,
    extId,
    fiscalizationType: config.fiscalizationType,
    paymentAlgorithm,
    amountValue,
    secretKey: config.secretKey,
  });

  const units = orderLines.filter((line) => !line.bundleDisplayOnly).flatMap((line) =>
    Array.from({ length: line.quantity }, (_, index) => ({
      extId: `${line.cartId}-${index + 1}`,
      name: line.fiscalName,
      needMark: line.needMark,
      grossKopecks: Math.round(line.unitPrice * 100),
    }))
  );
  const discountedUnits = distributeProductTotal(units, productsTotalKopecks);
  const ozonItems = discountedUnits.map((item) => ({
    extId: item.extId,
    name: item.name.slice(0, 300),
    needMark: item.needMark,
    price: { currencyCode: CURRENCY_CODE, value: String(item.value) },
    quantity: 1,
    type: "TYPE_PRODUCT",
    vat: config.vat,
  }));
  if (deliveryPriceKopecks > 0) {
    ozonItems.push({
      extId: `delivery-${deliveryMethod}`,
      name: "Доставка заказа",
      needMark: false,
      price: { currencyCode: CURRENCY_CODE, value: String(deliveryPriceKopecks) },
      quantity: 1,
      type: "TYPE_SERVICE",
      vat: config.vat,
    });
  }

  const now = new Date(createdAt).toISOString();
  const { error: insertError } = await db.from("payment_orders").insert({
    id: extId,
    status: "creating",
    amount_kopecks: totalKopecks,
    customer: {
      name: customerName,
      surname: customerSurname,
      phone: customerPhone,
      email: customerEmail,
      marketingConsent: body.marketingAccepted === true
        ? { acceptedAt: now, documentVersion: "2026-07-27" }
        : null,
    },
    items: orderLines,
    delivery: {
      method: deliveryMethod,
      country: deliveryMethod === "pickup" ? "Россия" : delivery.country?.trim() || "",
      region: deliveryRegion,
      city: deliveryCity,
      address: deliveryAddress,
      zip: pickupPoint ? "" : delivery.zip?.trim() || "",
      price: deliveryPrice,
      pointId: deliveryMethod === "pochta" ? delivery.pointId?.trim() || "" : "",
      deliveryDescription: deliveryMethod === "pochta" ? delivery.deliveryDescription?.trim() || "" : "",
      promoPercent,
      referralPercent,
      discountAmount: discount,
      paymentExpiresAt: expiresAt,
    },
    promo_code: promoCode || null,
    referral_code: referralCode || null,
    referral_owner_id: referrerId,
    promo_discount_percent: promoPercent,
    referral_discount_percent: referralPercent,
    bonus_spent: bonusSpent,
    bonus_discount_amount: bonusSpent,
    comment: body.comment?.trim().slice(0, 1000) || null,
    user_id: authUser?.id || null,
    agreement_accepted_at: now,
    offer_version: "2026-07-21",
    created_at: now,
    updated_at: now,
  });
  if (insertError) {
    return NextResponse.json(
      { error: "Не удалось сохранить заказ. Проверьте таблицу payment_orders в Supabase" },
      { status: 500 }
    );
  }

  if (promoCode && !freeOzonDelivery) {
    const { data: claimed, error: claimError } = await db.rpc("promo_claim_order", { p_order_id: extId });
    if (claimError || claimed !== true) {
      await db.from("payment_orders").update({ status: "creation_failed", updated_at: new Date().toISOString() }).eq("id", extId);
      return NextResponse.json({ error: claimError ? "Не удалось проверить лимит промокода" : "Промокод уже использован или ожидает оплаты" }, { status: claimError ? 503 : 400 });
    }
  }

  if (bonusSpent && authUser) {
    const { error: bonusError } = await db.from("bonus_ledger").insert({
      user_id: authUser.id,
      amount: -bonusSpent,
      kind: "order_payment",
      order_id: extId,
      product_id: ORDER_LEDGER_PRODUCT_ID,
      status: "reserved",
    });
    if (bonusError) {
      await db.from("payment_orders").update({ status: "creation_failed", updated_at: new Date().toISOString() }).eq("id", extId);
      return NextResponse.json({ error: "Не удалось зарезервировать бонусы" }, { status: 500 });
    }
  }

  try {
    const failToken = createPaymentReturnToken(extId, config.secretKey);
    const ozonResponse = await postToOzon<OzonCreateOrderResponse>("/v1/createOrder", {
      accessKey: config.accessKey,
      amount: { currencyCode: CURRENCY_CODE, value: amountValue },
      // Доставка оформляется на сайте для всех способов (Почта, самовывоз,
      // ручной ПВЗ Ozon). В Ozon открываем только обычную оплату.
      enableFiscalization: true,
      expiresAt,
      extId,
      failUrl: `${config.siteUrl}/payment/fail?order=${encodeURIComponent(extId)}&token=${failToken}`,
      fiscalizationPhone: customerPhone.replace(/\D/g, ""),
      fiscalizationType: config.fiscalizationType,
      items: ozonItems,
      mode: "MODE_FULL",
      notificationUrl: `${config.siteUrl}/api/ozon/notification`,
      paymentAlgorithm,
      receiptEmail: customerEmail,
      requestSign,
      successUrl: `${config.siteUrl}/payment/success?order=${encodeURIComponent(extId)}`,
    });

    const ozonOrderId = ozonResponse.order?.id;
    const payLink = ozonResponse.order?.payLink;
    if (!ozonOrderId || !payLink || !payLink.startsWith("https://")) {
      throw new Error("Ozon не вернул платежную ссылку");
    }

    await db.from("payment_orders").update({
      ozon_order_id: ozonOrderId,
      ozon_pay_link: payLink,
      is_test: ozonResponse.order?.isTestMode ?? null,
      status: "awaiting_payment",
      updated_at: new Date().toISOString(),
    }).eq("id", extId);

    return NextResponse.json({ orderId: extId, payLink });
  } catch (error) {
    await db.from("payment_orders").update({
      status: "creation_failed",
      updated_at: new Date().toISOString(),
    }).eq("id", extId);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Не удалось открыть оплату Ozon" },
      { status: 502 }
    );
  }
}
