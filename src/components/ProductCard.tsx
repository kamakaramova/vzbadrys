"use client";
import { useState } from "react";
import { ShoppingCart, Heart, Check } from "lucide-react";
import { Product } from "@/lib/products";
import { comparesBundlePrices } from "@/lib/bundle";
import { productImagePaths } from "@/lib/productImages";
import { showsSupplementDisclaimer } from "@/lib/productDisclaimer";
import { useCartStore } from "@/store/cartStore";
import { useAuthStore } from "@/store/authStore";

export default function ProductCard({ product }: { product: Product }) {
  const [added, setAdded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const mainImage = productImagePaths(product.id, 1)[0];
  const bundleOffer = comparesBundlePrices(product);
  const raisedBadge = (product.id === "collagen-cherry" && product.badge === "Новинка")
    || (bundleOffer && product.badge === "Выгодно");
  const addItem = useCartStore((s) => s.addItem);
  const toggleFavorite = useAuthStore((s) => s.toggleFavorite);
  const isFavorite = useAuthStore((s) => s.isFavorite(product.id));
  const user = useAuthStore((s) => s.user);
  const discount = product.oldPrice
    ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100)
    : null;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    addItem({ id: product.id, name: product.name, price: product.price, category: product.category, unit: product.weight });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <div className={`group flex h-full flex-col rounded-3xl border border-[#f0e8e0] bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${raisedBadge ? "" : "overflow-hidden"}`}>
      {/* Фото */}
      <a href={`/product/${product.id}`}>
        <div className={`relative aspect-[4/5] bg-[#fdf8f5] ${raisedBadge ? "rounded-t-3xl" : "overflow-hidden"}`}>
          {!imgError ? (
            <img
              src={mainImage}
              alt={product.name}
              onError={() => setImgError(true)}
              className={`w-full h-full object-cover ${raisedBadge ? "rounded-t-3xl" : ""}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="text-center">
                <div className="text-6xl mb-2">{product.category === "bads" ? "💊" : "🌱"}</div>
                <p className="text-xs text-[#aaa] px-4 text-center">{product.shortName}</p>
              </div>
            </div>
          )}
          {product.badge && (!bundleOffer || discount) && (
            <div className={`absolute px-3 py-1 rounded-full text-xs font-semibold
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
          {discount && !bundleOffer && (
            <div className="absolute right-3 top-3 rounded-full bg-[#FF6B6B] px-2.5 py-1 text-xs font-bold text-white">
              -{discount}%
            </div>
          )}
          <button
            onClick={(e) => { e.preventDefault(); if (user) toggleFavorite(product.id); }}
            title={user ? (isFavorite ? "Убрать из избранного" : "В избранное") : "Войдите, чтобы добавить в избранное"}
            className="absolute bottom-3 right-3 p-2 rounded-full bg-white shadow-sm opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-[#fdf8f5]"
          >
            <Heart size={16} className={isFavorite ? "fill-[#E8845A] text-[#E8845A]" : "text-[#E8845A]"} />
          </button>
        </div>
      </a>

      {/* Инфо */}
      <div className="flex flex-1 flex-col p-4">
        <a href={`/product/${product.id}`}>
          <h3 className="font-semibold text-sm text-[#1a1a1a] hover:text-[#E8845A] transition-colors leading-snug mb-1">{product.name}</h3>
        </a>
        <p className="text-xs text-[#aaa] mb-1">{product.weight}</p>
        {showsSupplementDisclaimer(product.id, product.category) && (
          <p className="mb-3 text-[10px] leading-snug text-[#9a918c]">БАД. Не является лекарственным средством.</p>
        )}
        {bundleOffer && Boolean(discount) && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff0c1] px-3 py-2 text-[#593017]">
            <span className="text-xs font-bold">Набором дешевле</span>
            <span className="rounded-full bg-[#a82a24] px-2.5 py-0.5 text-sm font-bold text-white">−{discount}%</span>
          </div>
        )}
        <div className="mt-auto">
          <span className="font-bold text-lg text-[#1a1a1a]">{product.stickPacks?.length ? "от " : ""}{product.price.toLocaleString("ru-RU")} ₽</span>
          {product.oldPrice && (
            <span className="ml-2 text-xs text-[#aaa] line-through">{product.oldPrice.toLocaleString("ru-RU")} ₽</span>
          )}
        </div>
        <div className="mt-3 flex justify-end">
          {product.stickPacks?.length ? (
            <a href={`/product/${product.id}`} className="rounded-full bg-[#E8845A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d4703f]">
              Выбрать набор
            </a>
          ) : <button
            onClick={handleAdd}
            className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
              added ? "bg-green-500 text-white" : "bg-[#E8845A] text-white hover:bg-[#d4703f]"
            }`}
          >
            {added ? <><Check size={14} /> Добавлено</> : <><ShoppingCart size={14} /> В корзину</>}
          </button>}
        </div>
      </div>
    </div>
  );
}
