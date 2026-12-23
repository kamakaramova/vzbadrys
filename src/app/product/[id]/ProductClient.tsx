"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { comparesBundlePrices, HEALTH_BUNDLE_ID } from "@/lib/bundle";
import { Product } from "@/lib/products";
import { stickPackCartId } from "@/lib/cartProductId";
import { productImagePaths, productMainImage } from "@/lib/productImages";
import { showsSupplementDisclaimer } from "@/lib/productDisclaimer";
import { ShoppingCart, Heart, FileText, ChevronLeft, ChevronRight, Check, Shield, AlertCircle, Copy, Share2, ExternalLink } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";
import { siteUrl } from "@/lib/siteUrl";
import NutritionTable from "@/components/NutritionTable";
import ProductReviews from "./ProductReviews";

type Tab = "description" | "composition" | "howto" | "docs" | "reviews";

export default function ProductClient({
  product,
  related,
  bundleProducts,
}: {
  product: Product;
  related: Product[];
  bundleProducts: Product[];
}) {
  const [activeTab, setActiveTab] = useState<Tab>("description");
  const [imageIndex, setImageIndex] = useState(0);
  // У БАДов список файлов известен заранее, поэтому показываем его сразу и строго
  // в порядке 1, 2, 3… Не ждём событий загрузки: браузер может закешировать первое
  // фото до того, как React успеет подписаться на onLoad.
  const bundleOffer = comparesBundlePrices(product);
  const imageCandidates = product.stickPacks || bundleOffer ? product.images : productImagePaths(product.id, 8);
  const hasFixedGallery = product.category === "bads";
  // Отмечаем, какие фото реально загрузились, и показываем их СТРОГО по порядку 1,2,3…
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const loadedImages = hasFixedGallery
    ? imageCandidates
    : imageCandidates.filter((src) => loadedMap[src]);
  const hasPhotos = loadedImages.length > 0;
  const raisedBadge = (product.id === "collagen-cherry" && product.badge === "Новинка")
    || (bundleOffer && product.badge === "Выгодно");
  const shownIndex = Math.min(imageIndex, Math.max(0, loadedImages.length - 1));
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const addItem = useCartStore((s) => s.addItem);
  const toggleFavorite = useAuthStore((s) => s.toggleFavorite);
  const isFavorite = useAuthStore((s) => s.isFavorite(product.id));
  const user = useAuthStore((s) => s.user);
  const stickPacks = product.stickPacks ?? [];
  const [selectedSticks, setSelectedSticks] = useState(stickPacks[0]?.sticks);
  const stickPack = stickPacks.find((option) => option.sticks === selectedSticks) ?? stickPacks[0];
  const smallestPack = stickPacks[0];
  const isSupplement = product.category === "bads" && !product.preview;
  const showDisclaimer = !product.preview && showsSupplementDisclaimer(product.id, product.category);

  // Для семян — выбор граммовки
  const isSeed = product.category === "seeds" && (product.weightVariants?.length ?? 0) > 0;
  const defaultVariantIdx = isSeed
    ? Math.max(0, product.weightVariants!.findIndex((v) => v.badge))
    : 0;
  const [variantIdx, setVariantIdx] = useState(defaultVariantIdx);
  const selectedVariant = isSeed ? product.weightVariants![variantIdx] : null;

  const activePrice = stickPack?.price ?? selectedVariant?.price ?? product.price;
  const activeOldPrice = stickPack ? undefined : selectedVariant ? selectedVariant.oldPrice : product.oldPrice;
  const bundleSavings = bundleOffer && activeOldPrice ? Math.round((1 - activePrice / activeOldPrice) * 100) : 0;
  const canPurchase = product.inStock && !product.preview &&
    (!stickPack || (product.stockQty ?? 0) >= stickPack.sticks * qty) &&
    (!bundleOffer || (product.stockQty ?? 0) >= qty);
  const productInformation = product.productInformation;
  const qualityPoints = productInformation ? [productInformation.shelfLife] : product.qualityPoints;
  // Счётчик вкладки и список ниже используют один и тот же набор файлов.
  const documents = product.documents.filter((document) => document.name.trim() && document.url.trim());
  const documentDescription = (name: string) => {
    if (name.includes("государственной регистрации")) return "Официальный документ именно для этого продукта.";
    if (name.includes("ISO")) return "Документы о системе качества и производственных стандартах.";
    return "Протокол лабораторных исследований продукта.";
  };

  const handleAddToCart = () => {
    if (!canPurchase) return;
    const unit = stickPack ? `${stickPack.sticks} стиков` : selectedVariant?.label;
    const cartId = stickPack ? stickPackCartId(product.id, stickPack.sticks)
      : selectedVariant ? `${product.id}-${selectedVariant.grams}g` : product.id;
    for (let i = 0; i < qty; i++) {
      addItem({
        id: cartId,
        name: unit ? `${product.name}, ${unit}` : product.name,
        price: activePrice,
        image: loadedImages[0] ?? (stickPack ? undefined : productImagePaths(product.id, 1)[0]),
        category: product.category,
        unit: unit ?? product.weight,
      });
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  const shareUrl = () => siteUrl(`/product/${encodeURIComponent(product.id)}`);
  const copyLink = async () => {
    await navigator.clipboard.writeText(shareUrl());
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  };
  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text: `Посмотрите ${product.name} на «взБАДрись»`, url: shareUrl() });
        return;
      } catch (error) {
        if ((error as DOMException).name === "AbortError") return;
      }
    }
    await copyLink();
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "description", label: "Описание" },
    { key: "composition", label: "Состав" },
    { key: "howto", label: "Как принимать" },
    { key: "docs", label: productInformation && documents.length === 0 ? "Документы" : `Документы (${documents.length})` },
  ];
  if (!product.preview) tabs.push({ key: "reviews", label: "Отзывы" });

  return (
    <main className="min-h-screen">
      {/* Хлебные крошки */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <nav className="flex items-center gap-2 text-sm text-[#aaa]">
          <Link href="/" className="hover:text-[#E8845A]">Главная</Link>
          <span>/</span>
          <Link href="/catalog" className="hover:text-[#E8845A]">Каталог</Link>
          {!product.preview && <>
            <span>/</span>
            <Link href={`/catalog?cat=${product.category}`} className="hover:text-[#E8845A]">
              БАДы
            </Link>
          </>}
          <span>/</span>
          <span className="text-[#1a1a1a]">{product.shortName}</span>
        </nav>
      </div>

      {/* Основной блок */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
        <div className={stickPack && !hasPhotos ? "max-w-3xl" : "grid md:grid-cols-2 gap-6 sm:gap-12"}>
          {/* Галерея */}
          {(!stickPack || hasPhotos) && <div className="min-w-0 w-full">
            {/* Невидимая предзагрузка — определяем, какие фото реально существуют */}
            {!hasFixedGallery && (
              <div style={{ display: "none" }}>
                {imageCandidates.map((src) => (
                  <img
                    key={src}
                    src={src}
                    alt=""
                    onLoad={() => setLoadedMap((prev) => (prev[src] ? prev : { ...prev, [src]: true }))}
                    onError={() => {}}
                  />
                ))}
              </div>
            )}

            <div className="flex min-w-0 w-full flex-col-reverse gap-3 sm:flex-row">
              {/* Лента миниатюр слева (как на маркетплейсах) */}
              {loadedImages.length > 1 && (
                <div className="flex flex-row sm:flex-col gap-2 w-full sm:w-16 flex-shrink-0 sm:max-h-[460px] overflow-x-auto sm:overflow-y-auto">
                  {loadedImages.map((src, i) => (
                    <button
                      key={src}
                      type="button"
                      aria-label={`Фото ${i + 1} из ${loadedImages.length}`}
                      aria-pressed={i === shownIndex}
                      onClick={() => setImageIndex(i)}
                      className={`aspect-[4/5] w-14 sm:w-full rounded-xl overflow-hidden bg-[#fdf8f5] border-2 flex-shrink-0 transition-colors ${i === shownIndex ? "border-[#E8845A]" : "border-[#f0e8e0] hover:border-[#f5c9b0]"}`}
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {/* Главное фото */}
              <div className={`relative aspect-[4/5] min-w-0 w-full max-w-full flex-1 bg-[#fdf8f5] rounded-2xl flex items-center justify-center sm:max-w-[460px] ${raisedBadge ? "" : "overflow-hidden"}`}>
                {hasPhotos ? (
                  <img src={loadedImages[shownIndex]} alt={product.name} className="block w-full h-full max-w-full rounded-2xl object-cover" />
                ) : (
                  <div className="text-center">
                    <div className="text-[100px]">{product.category === "bads" ? "💊" : "🌱"}</div>
                    <p className="text-sm text-[#aaa] mt-2">{product.name}</p>
                  </div>
                )}
                {loadedImages.length > 1 && (
                  <>
                    <button type="button" aria-label="Предыдущее фото" onClick={() => setImageIndex((i) => (i - 1 + loadedImages.length) % loadedImages.length)} className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/90 rounded-full shadow flex items-center justify-center hover:bg-white">
                      <ChevronLeft size={16} />
                    </button>
                    <button type="button" aria-label="Следующее фото" onClick={() => setImageIndex((i) => (i + 1) % loadedImages.length)} className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 bg-white/90 rounded-full shadow flex items-center justify-center hover:bg-white">
                      <ChevronRight size={16} />
                    </button>
                  </>
                )}
                {product.badge && (!bundleOffer || bundleSavings > 0) && (
                  <div className={`absolute px-3 py-1.5 rounded-full text-xs font-bold
                    ${raisedBadge ? "top-0 right-3 z-10 -translate-y-3/4 shadow-sm" : bundleOffer ? "top-3 right-3" : "top-3 left-3"}
                    ${product.badge === "Хит" ? "bg-[#E8845A] text-white" : ""}
                    ${product.badge === "Новинка" ? "bg-[#4CAF50] text-white" : ""}
                    ${product.badge === "Скидка" ? "bg-[#FF6B6B] text-white" : ""}
                    ${product.badge === "Осталось мало" ? "bg-[#F4B740] text-[#332304]" : ""}
                    ${product.badge === "Выгодно" ? "border border-white/60 bg-[#ffce50] text-[#492308] shadow-sm" : ""}
                  `}>
                    {product.badge}
                  </div>
                )}
              </div>
            </div>
          </div>}

          {/* Инфо */}
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1a1a1a] mb-2">{product.name}</h1>
            {product.bundleComponents?.length ? (
              <div className="mb-5 rounded-2xl border border-[#f0e8e0] bg-[#fff8f5] p-4">
                <p className="mb-2 text-sm font-bold text-[#1a1a1a]">Что входит в набор</p>
                <ul className="space-y-1 text-sm text-[#6b6b6b]">
                  {product.bundleComponents.map((component, index) => (
                    <li key={component.productId}>
                      <Link className="underline decoration-[#E8845A] underline-offset-2 hover:text-[#E8845A]" href={`/product/${component.productId}`}>
                        {product.compositionDetails[index]?.title ?? component.productId}
                      </Link>{!component.stickPack && ` · ${component.quantity} шт.`}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <p className="text-sm text-[#aaa]">
                {isSeed ? `Фасовки: ${product.weightVariants!.map((v) => v.label).join(" · ")}` : product.weight}
              </p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => void handleShare()} className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-semibold border border-[#f0e8e0] text-[#6b6b6b] hover:border-[#E8845A] hover:text-[#E8845A] hover:bg-[#fff8f5] transition-colors">
                  <Share2 size={15} /> Поделиться
                </button>
                <button onClick={() => void copyLink()} className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-semibold border transition-colors ${linkCopied ? "border-green-500 bg-green-50 text-green-700" : "border-[#f0e8e0] text-[#6b6b6b] hover:border-[#E8845A] hover:text-[#E8845A] hover:bg-[#fff8f5]"}`}>
                  {linkCopied ? <Check size={15} /> : <Copy size={15} />} {linkCopied ? "Скопировано" : "Копировать ссылку"}
                </button>
              </div>
            </div>

            {/* Кому подойдёт */}
            {product.whoNeeds.length > 0 && <div className="bg-[#fdf8f5] border border-[#f0e8e0] rounded-2xl p-5 mb-5">
              <div className="flex items-center gap-2 mb-3">
                <Check size={16} className="text-[#E8845A]" />
                <p className="text-xs font-semibold text-[#E8845A] uppercase tracking-widest">Кому подойдёт</p>
              </div>
              <ul className="flex flex-col gap-2">
                {product.whoNeeds.map((w, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-[#1a1a1a]">
                    <Check size={14} className="text-[#E8845A] mt-0.5 flex-shrink-0" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>}

            {stickPack && (
              <fieldset className="mb-4">
                <legend className="mb-2 text-sm font-bold text-[#3d302a]">Выберите набор</legend>
                <div className="grid max-w-72 grid-cols-2 gap-2 min-[900px]:max-w-[26rem] min-[900px]:grid-cols-3">
                  {stickPacks.map((option) => {
                    const selected = option.sticks === stickPack.sticks;
                    const benefit = Math.round(100 * (1 - (option.price / option.sticks) / (smallestPack.price / smallestPack.sticks)));
                    return (
                      <button
                        key={option.sticks}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => { setSelectedSticks(option.sticks); setQty(1); setAdded(false); }}
                        className={`relative rounded-xl border py-2 pl-3 pr-10 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ae542f] ${selected ? "border-[#c66d48] bg-[#fff4ee]" : "border-[#e8dcd4] bg-white hover:bg-[#fff8f5]"}`}
                      >
                        <span className="block whitespace-nowrap text-xs font-semibold">{option.sticks} стиков</span>
                        <span className="mt-0.5 block whitespace-nowrap text-sm font-bold">{option.price.toLocaleString("ru-RU")} ₽</span>
                        {benefit > 0 && (
                          <span
                            className="absolute -right-1 -top-1 z-10 inline-flex size-9 items-center justify-center rounded-full border-2 border-white bg-[#c73518] text-[11px] font-bold leading-none text-white"
                            title="Выгода от цены за стик в пробном наборе"
                          >
                            <span aria-hidden="true">−{benefit}%</span>
                            <span className="sr-only">Выгода {benefit}%</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* Выбор граммовки (только для семян) */}
            {isSeed && product.weightVariants && (
              <div className="mb-5">
                <p className="text-xs font-semibold text-[#6b6b6b] uppercase tracking-wide mb-2">Выберите объём</p>
                <div className="flex flex-wrap gap-2">
                  {product.weightVariants.map((v, i) => {
                    const vDiscount = v.oldPrice ? Math.round(((v.oldPrice - v.price) / v.oldPrice) * 100) : null;
                    return (
                      <button
                        key={i}
                        onClick={() => setVariantIdx(i)}
                        className={`relative flex flex-col items-center px-4 py-2.5 rounded-2xl border-2 transition-all text-sm font-semibold ${
                          variantIdx === i
                            ? "border-[#E8845A] bg-[#fff8f5] text-[#E8845A]"
                            : "border-[#f0e8e0] text-[#6b6b6b] hover:border-[#f5c9b0]"
                        }`}
                      >
                        <span className="font-bold">{v.label}</span>
                        <span className={`text-xs mt-0.5 ${variantIdx === i ? "text-[#E8845A]" : "text-[#aaa]"}`}>{v.price.toLocaleString("ru-RU")} ₽</span>
                        {vDiscount && (
                          <span className="absolute -top-2 -right-2 bg-[#FF6B6B] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">-{vDiscount}%</span>
                        )}
                        {v.badge && !vDiscount && (
                          <span className="absolute -top-2 -right-2 bg-[#E8845A] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">{v.badge}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Цена */}
            <div className="mb-5">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-bold">{activePrice.toLocaleString("ru-RU")} ₽</span>
                {stickPack && (
                  <span className="text-sm text-[#6b625e]">
                    {(stickPack.price / stickPack.sticks).toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽ за стик
                  </span>
                )}
                {activeOldPrice && !bundleOffer && <span className="text-lg text-[#aaa] line-through">{activeOldPrice.toLocaleString("ru-RU")} ₽</span>}
                {activeOldPrice && !bundleOffer && (
                  <span className="rounded-full bg-[#FF6B6B] px-2.5 py-1 text-sm font-bold text-white">
                    −{Math.round(((activeOldPrice - activePrice) / activeOldPrice) * 100)}%
                    {product.id === HEALTH_BUNDLE_ID && " уже в цене набора"}
                  </span>
                )}
              </div>
              {bundleSavings > 0 && activeOldPrice && (
                <div className="mt-3 flex max-w-md flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f1cd64] bg-[#fff0c1] px-4 py-3 text-[#593017]">
                  <div>
                    <p className="font-bold">Набором дешевле</p>
                    <p className="text-sm">По отдельности {activeOldPrice.toLocaleString("ru-RU")} ₽</p>
                  </div>
                  <p className="inline-flex rounded-full bg-[#a82a24] px-3.5 py-1 text-xl font-bold text-white" aria-label={`На ${bundleSavings}% дешевле`}>−{bundleSavings}%</p>
                </div>
              )}
            </div>
            {showDisclaimer && (
              <p className="-mt-2 mb-5 text-xs font-medium leading-relaxed text-[#756c67]">БАД. Не является лекарственным средством.</p>
            )}

            {/* Количество + корзина */}
            {product.preview ? (
              <p className="mb-5 inline-flex rounded-full bg-[#f7ede7] px-4 py-2 text-sm font-semibold text-[#6b4534]">
                Скоро в продаже
              </p>
            ) : <><div className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 mb-4">
              <div className="flex items-center border border-[#f0e8e0] rounded-full">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-10 h-10 flex items-center justify-center text-[#6b6b6b] hover:bg-[#fdf8f5] rounded-full text-lg">−</button>
                <span className="w-10 text-center font-semibold text-sm">{qty}</span>
                <button onClick={() => setQty((q) => q + 1)} className="w-10 h-10 flex items-center justify-center text-[#6b6b6b] hover:bg-[#fdf8f5] rounded-full text-lg">+</button>
              </div>
              <button
                onClick={handleAddToCart}
                disabled={!canPurchase}
                className={`new-year-snow-cap min-w-[190px] flex-1 flex items-center justify-center gap-2 font-semibold py-3 rounded-full transition-all disabled:cursor-not-allowed disabled:bg-[#b9b5b2] disabled:text-white ${added ? "bg-green-500 text-white" : "bg-[#E8845A] hover:bg-[#d4703f] text-white hover:-translate-y-0.5 hover:shadow-lg"}`}
              >
                {!canPurchase ? "Недостаточно в наличии" : added ? <><Check size={18} /> Добавлено!</> : <><ShoppingCart size={18} /> В корзину</>}
              </button>
              <button
                onClick={() => user ? toggleFavorite(product.id) : undefined}
                title={user ? (isFavorite ? "Убрать из избранного" : "В избранное") : "Войдите, чтобы добавить"}
                className={`p-3 rounded-full border transition-all ${isFavorite ? "bg-[#E8845A] border-[#E8845A] text-white" : "border-[#f0e8e0] hover:bg-[#fdf8f5] text-[#E8845A]"}`}
              >
                <Heart size={20} className={isFavorite ? "fill-white" : ""} />
              </button>
            </div>
            <p className="text-sm font-semibold text-center mb-5">
              Итого: {(activePrice * qty).toLocaleString("ru-RU")} ₽
              {stickPack && <span className="text-[#aaa] font-normal"> · {stickPack.sticks * qty} стиков</span>}
              {isSeed && selectedVariant && <span className="text-[#aaa] font-normal"> · {selectedVariant.label}</span>}
            </p></>}

            {/* Качество */}
            <div className="border border-[#f0e8e0] rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Shield size={15} className="text-[#E8845A]" />
                <p className="text-xs font-semibold text-[#aaa] uppercase tracking-widest">
                  {productInformation ? "Срок годности" : "Состав и качество"}
                </p>
              </div>
              <ul className="flex flex-col gap-2">
                {qualityPoints.map((q, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <Check size={14} className="text-[#E8845A] mt-0.5 flex-shrink-0" />
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Вкладки */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-1 border-b border-[#f0e8e0] mb-6 sm:mb-8 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`shrink-0 px-4 sm:px-5 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${activeTab === tab.key ? "border-[#E8845A] text-[#E8845A]" : "border-transparent text-[#6b6b6b] hover:text-[#1a1a1a]"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "description" && (
          <div className="max-w-3xl space-y-10">
            {/* Описание */}
            <div>
              <p className="text-[#1a1a1a] leading-relaxed text-base">{product.description}</p>
            </div>

            {product.descriptionSections?.map((section) => (
              <section key={section.title} className="space-y-4">
                <h3 className="text-xl font-bold">{section.title}</h3>
                {section.intro && <p className="leading-relaxed text-[#6b625e]">{section.intro}</p>}
                <dl className={`grid gap-3 ${section.items.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                  {section.items.map((item) => (
                    <div key={item.title} className="rounded-2xl border border-[#f0e8e0] bg-[#fdf8f5] p-4 sm:p-5">
                      <dt className="mb-1.5 font-semibold text-[#583527]">{item.title}</dt>
                      <dd className="text-sm leading-relaxed text-[#6b625e]">{item.desc}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}

            {bundleProducts.length > 0 ? (
              <div className="space-y-8">
                {bundleProducts.map((item) => (
                  <section key={item.id} className="rounded-2xl border border-[#f0e8e0] bg-[#fffaf7] p-5 sm:p-6">
                    <h3 className="mb-3 text-xl font-bold">{item.name}</h3>
                    <p className="mb-5 text-sm leading-relaxed text-[#6b6b6b]">{item.description}</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {item.benefits.map((benefit) => (
                        <div key={benefit.title} className="rounded-xl bg-white p-4">
                          <p className="mb-1 font-semibold text-[#E8845A]">{benefit.title}</p>
                          <p className="text-sm leading-relaxed text-[#6b6b6b]">{benefit.desc}</p>
                        </div>
                      ))}
                    </div>
                    <p className="mt-5 mb-2 text-sm font-semibold">Когда может пригодиться</p>
                    <ul className="space-y-1 text-sm text-[#6b6b6b]">
                      {item.whoNeeds.map((need) => <li key={need}>• {need}</li>)}
                    </ul>
                    <Link href={`/product/${item.id}`} className="mt-5 inline-block text-sm font-semibold text-[#E8845A] underline underline-offset-4 hover:text-[#d4703f]">
                      Открыть карточку {item.shortName}
                    </Link>
                  </section>
                ))}
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-bold mb-6">{stickPack ? "О формате" : "Что даёт регулярный приём"}</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {product.benefits.map((b, i) => (
                    <div key={i} className="bg-[#fdf8f5] rounded-2xl p-5">
                      <p className="font-semibold text-sm text-[#E8845A] mb-2">{b.title}</p>
                      <p className="text-sm text-[#6b6b6b] leading-relaxed">{b.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Кому подойдёт */}
            {product.whoNeeds.length > 0 && <div className="bg-gradient-to-br from-[#FDDCCA]/40 to-[#fdf8f5] rounded-2xl p-6">
              <h3 className="text-lg font-bold mb-4">{product.bundleComponents?.length ? "Кому подойдёт набор" : "Кому особенно нужен"}</h3>
              <ul className="grid sm:grid-cols-2 gap-2.5">
                {product.whoNeeds.map((w, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-[#1a1a1a]">
                    <Check size={15} className="text-[#E8845A] mt-0.5 flex-shrink-0" />
                    {w}
                  </li>
                ))}
              </ul>
            </div>}
            {!product.preview && <div className="pt-2">
              <h3 className="text-xl font-bold mb-5">Отзывы покупателей</h3>
              <ProductReviews productId={product.id} />
            </div>}
          </div>
        )}

        {activeTab === "composition" && (
          <div className="max-w-3xl space-y-6">
            <div className="bg-[#fdf8f5] rounded-2xl p-6">
              <p className="text-xs font-semibold text-[#aaa] uppercase tracking-widest mb-2">Полный состав</p>
              <p className="text-[#1a1a1a] leading-relaxed">{product.composition}</p>
            </div>
            {product.nutritionLabel && <NutritionTable nutrition={product.nutritionLabel} />}
            {product.compositionDetails.length > 0 && (
              <>
                <h3 className="text-lg font-bold">{product.bundleComponents?.length ? "Состав каждой баночки" : "Почему именно такие формы"}</h3>
                <div className="flex flex-col gap-4">
                  {product.compositionDetails.map((c, i) => (
                    <div key={i} className="border border-[#f0e8e0] rounded-2xl p-5">
                      <p className="font-semibold text-sm text-[#E8845A] mb-2">{c.title}</p>
                      <p className="text-sm text-[#6b6b6b] leading-relaxed">{c.desc}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === "howto" && (
          <div className="max-w-xl">
            <div className="bg-[#fdf8f5] rounded-2xl p-6">
              <p className="text-xs font-semibold text-[#aaa] uppercase tracking-widest mb-3">Схема приёма</p>
              <p className="whitespace-pre-line text-[#1a1a1a] leading-relaxed">{product.howToTake}</p>
            </div>
            {showDisclaimer && (
              <p className="mt-4 text-xs leading-relaxed text-[#8f8782]">БАД. Не является лекарственным средством. Перед применением проконсультируйтесь со специалистом.</p>
            )}
          </div>
        )}

        {activeTab === "docs" && (
          <div className="max-w-2xl flex flex-col gap-3">
            {productInformation && (
              <section className="space-y-3 rounded-2xl border border-[#f0e8e0] p-4 sm:p-5">
                <h3 className="font-semibold text-[#1a1a1a]">Сведения о товаре</h3>
                <dl className="space-y-3 text-sm leading-relaxed">
                  <div>
                    <dt className="font-medium text-[#1a1a1a]">Изготовитель</dt>
                    <dd className="text-[#6b625e]">{productInformation.manufacturer}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#1a1a1a]">Условия хранения</dt>
                    <dd className="text-[#6b625e]">{productInformation.storage}</dd>
                  </div>
                </dl>
              </section>
            )}
            {documents.length === 0 && (product.preview ? (
              <p className="text-sm text-[#6b625e]">Документы появятся перед открытием продаж.</p>
            ) : (
              <p className="text-sm text-[#6b625e]">
                По вопросам о документах <Link href="/contacts" className="font-medium text-[#C45E36] underline underline-offset-2">напишите нам</Link>.
              </p>
            ))}
            {isSupplement && <>
            <details className="group overflow-hidden rounded-2xl border border-[#f0d8ca] bg-gradient-to-br from-[#fff8f4] to-[#fdf8f5]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FDDCCA] text-[#C45E36]">
                    <Shield size={20} />
                  </span>
                  <span>
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-[#C45E36]">Вопрос</span>
                    <span className="block font-bold leading-snug text-[#1a1a1a]">Как проверить подлинность наших БАДов?</span>
                  </span>
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#efc6b3] text-lg font-medium text-[#C45E36] transition-transform group-open:rotate-45">+</span>
              </summary>

              <div className="border-t border-[#f0d8ca] bg-white/70 p-4 sm:p-5">
                <p className="text-sm leading-relaxed text-[#4f4945]">
                  <b className="text-[#1a1a1a]">Ответ.</b> Если на упаковке есть код Data Matrix системы «Честный ЗНАК», отсканируйте его, чтобы проверить сведения о товаре.
                </p>

                <ol className="mt-5 space-y-4">
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8845A] text-xs font-bold text-white">1</span>
                    <p className="pt-0.5 text-sm leading-relaxed text-[#4f4945]">
                      <b className="text-[#1a1a1a]">Откройте сканер:</b> в мобильном приложении «Госуслуги» выберите «Госкан» или откройте сканер в приложении «Честный ЗНАК».
                    </p>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8845A] text-xs font-bold text-white">2</span>
                    <p className="pt-0.5 text-sm leading-relaxed text-[#4f4945]">
                      <b className="text-[#1a1a1a]">Наведите камеру на квадратный код Data Matrix</b> на упаковке. Не путайте его с обычным линейным штрихкодом.
                    </p>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8845A] text-xs font-bold text-white">3</span>
                    <p className="pt-0.5 text-sm leading-relaxed text-[#4f4945]">
                      <b className="text-[#1a1a1a]">Проверьте результат:</b> приложение покажет статус кода и сведения о товаре. Название и производитель должны соответствовать информации на упаковке.
                    </p>
                  </li>
                </ol>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <a href="https://www.gosuslugi.ru/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E8845A] px-4 py-2.5 text-sm font-semibold text-[#C45E36] transition-colors hover:bg-[#fff1ea]">
                    Открыть Госуслуги <ExternalLink size={14} />
                  </a>
                  <a href="https://markirovka.ru/knowledge/obshchie-voprosi-markirovki/mp-chz-consumer/sposoby-ustanovki-prilozheniya-chestnyy-znak" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#E8845A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#d4703f]">
                    Скачать «Честный ЗНАК» <ExternalLink size={14} />
                  </a>
                </div>

                <p className="mt-4 rounded-xl bg-[#fdf3ed] px-3.5 py-3 text-xs leading-relaxed text-[#756c67]">
                  Напишите нам, если код не считывается, приложение сообщает о проблеме или данные не совпадают с информацией на упаковке. Поможем всё проверить.
                </p>
              </div>
            </details>
            </>}
            {documents.length > 0 && <>

            <p className="text-sm text-[#777] leading-relaxed">Все документы доступны в PDF и открываются в новой вкладке.</p>
            {documents.map((doc, i) => (
              <a key={i} href={doc.url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 rounded-2xl border border-[#f0e8e0] bg-[#fdf8f5] p-4 transition-colors hover:bg-[#FDDCCA]/30">
                <FileText size={22} className="shrink-0 text-[#E8845A]" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-[#252525]">{doc.name}</span>
                  <span className="mt-1 block text-sm text-[#777]">{documentDescription(doc.name)}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E8845A] px-3 py-1.5 text-xs font-semibold text-[#E8845A] transition-colors group-hover:bg-[#E8845A] group-hover:text-white">
                  Открыть PDF <ExternalLink size={14} />
                </span>
              </a>
            ))}
            <details className="mt-2 rounded-2xl border border-[#f0e8e0] bg-[#fdf8f5] px-4 py-3 text-sm text-[#6b6b6b]">
              <summary className="cursor-pointer font-semibold text-[#1a1a1a]">Что подтверждают эти документы?</summary>
              <div className="mt-3 space-y-2 leading-relaxed">
                <p><b>СГР.</b> Подтверждает государственную регистрацию продукта как БАД.</p>
                <p><b>ISO и другие сертификаты.</b> Содержит документы о системе качества производства.</p>
              </div>
            </details>
            </>}
          </div>
        )}

        {activeTab === "reviews" && <ProductReviews productId={product.id} />}
      </section>

      {/* Похожие */}
      {related.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <h2 className="text-2xl font-bold mb-8">Похожие товары</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((p) => (
              <Link key={p.id} href={`/product/${p.id}`} className="block bg-white rounded-3xl border border-[#f0e8e0] p-5 hover:shadow-lg transition-all hover:-translate-y-1">
                <div className="relative mb-4 aspect-[4/5] overflow-hidden rounded-2xl bg-[#fdf8f5]">
                  <Image
                    src={productMainImage(p)}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover"
                  />
                </div>
                <p className="font-semibold text-sm mb-1">{p.name}</p>
                <p className="text-xs text-[#aaa] mb-1">{p.weight}</p>
                {showsSupplementDisclaimer(p.id, p.category) && (
                  <p className="mb-3 text-[10px] leading-snug text-[#9a918c]">БАД. Не является лекарственным средством.</p>
                )}
                <p className="font-bold text-[#E8845A]">{p.price.toLocaleString("ru-RU")} ₽</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
