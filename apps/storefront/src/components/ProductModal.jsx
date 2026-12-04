import React, { useState } from 'react';
import { X, Flame, ShoppingBag, Sparkles } from 'lucide-react';
import { FALLBACK_FOOD_SVG, formatINR } from '../../../../packages/shared/api.js';

export default function ProductModal({
  product,
  initialWeight,
  onClose,
  onAddToCart,
}) {
  const variants = product.variants?.length
    ? product.variants
    : [{ weight: '250g', price: 199 }];
  const [selectedWeight, setSelectedWeight] = useState(
    initialWeight || variants[0].weight
  );
  const [qty, setQty] = useState(1);

  const activeVariant =
    variants.find((v) => v.weight === selectedWeight) || variants[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#EADBC8] bg-[#FFFBF5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-[#2A1C12] shadow hover:bg-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid md:grid-cols-2">
          <div className="aspect-square bg-[#F7EDE0]">
            <img
              src={product.image_url || FALLBACK_FOOD_SVG}
              alt={product.name}
              onError={(e) => {
                e.currentTarget.src = FALLBACK_FOOD_SVG;
              }}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-col p-6">
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-full bg-[#F7EDE0] px-3 py-1 text-xs font-semibold text-[#5A3D28]">
                {product.category}
              </span>
              {product.spice_level && product.spice_level !== 'None' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                  <Flame className="h-3.5 w-3.5" />
                  {product.spice_level}
                </span>
              )}
            </div>

            <h2 className="font-display text-2xl font-bold text-[#2A1C12]">
              {product.name}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6B4F3A]">
              {product.description}
            </p>

            {product.ingredients && (
              <div className="mt-4 rounded-xl border border-[#EADBC8] bg-white p-3">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                  <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                  Key Ingredients
                </div>
                <p className="text-xs leading-relaxed text-[#4E3727]">
                  {product.ingredients}
                </p>
              </div>
            )}

            <div className="mt-5">
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                Select Pack Size
              </label>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => (
                  <button
                    key={v.weight}
                    type="button"
                    onClick={() => setSelectedWeight(v.weight)}
                    className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                      v.weight === activeVariant.weight
                        ? 'border-[#B43B1B] bg-[#FFF2EC] text-[#B43B1B]'
                        : 'border-[#EADBC8] bg-white text-[#5A3D28]'
                    }`}
                  >
                    {v.weight} — {formatINR(v.price)}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto flex items-center gap-3 pt-6">
              <div className="flex items-center rounded-xl border border-[#EADBC8] bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-2 text-lg font-bold text-[#5A3D28]"
                >
                  -
                </button>
                <span className="w-8 text-center text-sm font-bold">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(20, q + 1))}
                  className="px-3 py-2 text-lg font-bold text-[#5A3D28]"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddToCart(product, activeVariant, qty);
                  onClose();
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#B43B1B] px-5 py-3 text-sm font-semibold text-white shadow hover:bg-[#932D12]"
              >
                <ShoppingBag className="h-4 w-4" />
                Add {formatINR(activeVariant.price * qty)}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
