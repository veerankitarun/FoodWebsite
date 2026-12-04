import React, { useState } from 'react';
import { Flame, Plus, Minus, ShoppingBag, Eye } from 'lucide-react';
import { FALLBACK_FOOD_SVG, formatINR } from '../../../../packages/shared/api.js';

const SPICE_BADGE = {
  Spicy: 'bg-red-100 text-red-800 border-red-200',
  Medium: 'bg-amber-100 text-amber-800 border-amber-200',
  Mild: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  None: 'bg-stone-100 text-stone-700 border-stone-200',
};

export default function ProductCard({
  product,
  cartItems,
  onAddToCart,
  onUpdateQty,
  onInspect,
}) {
  const variants = product.variants?.length
    ? product.variants
    : [{ weight: '250g', price: 199 }];
  const [selectedWeight, setSelectedWeight] = useState(variants[0].weight);

  const activeVariant =
    variants.find((v) => v.weight === selectedWeight) || variants[0];

  const cartEntry = cartItems.find(
    (item) =>
      item.productId === product.id && item.weight === activeVariant.weight
  );

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-[#EADBC8] bg-white food-card-shadow transition-transform duration-200 hover:-translate-y-0.5">
      <div
        onClick={() => onInspect(product, activeVariant.weight)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#F7EDE0]"
      >
        <img
          src={product.image_url || FALLBACK_FOOD_SVG}
          alt={product.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = FALLBACK_FOOD_SVG;
          }}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#5A3D28] shadow-sm">
            {product.category}
          </span>
          {product.is_featured && (
            <span className="rounded-full bg-[#B43B1B] px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
              Bestseller
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspect(product, activeVariant.weight);
          }}
          aria-label={`View details for ${product.name}`}
          className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-[#2A1C12] opacity-0 shadow transition-opacity group-hover:opacity-100"
        >
          <Eye className="h-3.5 w-3.5" /> Quick View
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="mb-1.5 flex items-start justify-between gap-2">
          <h3
            onClick={() => onInspect(product, activeVariant.weight)}
            className="cursor-pointer font-display text-lg font-bold leading-snug text-[#2A1C12] hover:text-[#B43B1B]"
          >
            {product.name}
          </h3>
          {product.spice_level && product.spice_level !== 'None' && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                SPICE_BADGE[product.spice_level] || SPICE_BADGE.Medium
              }`}
            >
              <Flame className="h-3 w-3" />
              {product.spice_level}
            </span>
          )}
        </div>

        <p className="mb-3 line-clamp-2 text-sm leading-relaxed text-[#6B4F3A]">
          {product.description}
        </p>

        <div className="mb-4 flex flex-wrap gap-1.5">
          {variants.map((v) => {
            const isSelected = v.weight === activeVariant.weight;
            return (
              <button
                key={v.weight}
                type="button"
                onClick={() => setSelectedWeight(v.weight)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'border-[#B43B1B] bg-[#FFF2EC] text-[#B43B1B]'
                    : 'border-[#EADBC8] bg-[#FFFBF5] text-[#5A3D28] hover:border-[#C9A98A]'
                }`}
              >
                {v.weight}
              </button>
            );
          })}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#F4EAE0] pt-3">
          <div>
            <span className="text-xl font-bold text-[#2A1C12]">
              {formatINR(activeVariant.price)}
            </span>
            <span className="ml-1 text-xs text-[#8C6D56]">
              / {activeVariant.weight}
            </span>
          </div>

          {cartEntry ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#B43B1B] bg-[#FFF2EC] px-2 py-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateQty(
                    product.id,
                    activeVariant.weight,
                    cartEntry.quantity - 1
                  )
                }
                aria-label="Decrease quantity"
                className="rounded-lg p-1 text-[#B43B1B] hover:bg-white"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-[1.25rem] text-center text-sm font-bold text-[#B43B1B]">
                {cartEntry.quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateQty(
                    product.id,
                    activeVariant.weight,
                    cartEntry.quantity + 1
                  )
                }
                aria-label="Increase quantity"
                className="rounded-lg p-1 text-[#B43B1B] hover:bg-white"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart(product, activeVariant)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B43B1B] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#932D12]"
            >
              <ShoppingBag className="h-4 w-4" />
              Add
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
