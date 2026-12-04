import React from 'react';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight, Truck } from 'lucide-react';
import { FALLBACK_FOOD_SVG, formatINR } from '../../../../packages/shared/api.js';

export default function CartDrawer({
  isOpen,
  onClose,
  cartItems,
  storeInfo,
  onUpdateQty,
  onRemoveItem,
  onProceedToCheckout,
}) {
  if (!isOpen) return null;

  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const freeAbove = storeInfo?.free_shipping_above ?? 799;
  const baseShipping = storeInfo?.shipping_fee ?? 60;
  const shippingFee = subtotal === 0 || subtotal >= freeAbove ? 0 : baseShipping;
  const total = subtotal + shippingFee;
  const remainingForFree = Math.max(0, freeAbove - subtotal);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-[#FFFBF5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EADBC8] bg-white px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-[#B43B1B]" />
            <h2 className="font-display text-xl font-bold text-[#2A1C12]">
              Your Basket
            </h2>
            <span className="rounded-full bg-[#F7EDE0] px-2.5 py-0.5 text-xs font-bold text-[#5A3D28]">
              {cartItems.reduce((s, i) => s + i.quantity, 0)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#5A3D28] hover:bg-[#F7EDE0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-[#EADBC8] bg-[#FFF7ED] px-5 py-2.5 text-xs text-[#6B4F3A]">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 shrink-0 text-[#B43B1B]" />
            {subtotal === 0 ? (
              <span>Free delivery on orders above {formatINR(freeAbove)}</span>
            ) : remainingForFree > 0 ? (
              <span>
                Add <strong>{formatINR(remainingForFree)}</strong> more for{' '}
                <strong>FREE shipping</strong>!
              </span>
            ) : (
              <span className="font-semibold text-[#2E5A36]">
                Yay! You unlocked FREE delivery on this order.
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {cartItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-3 rounded-full bg-[#F7EDE0] p-4 text-[#B43B1B]">
                <ShoppingBag className="h-8 w-8" />
              </div>
              <p className="font-display text-lg font-semibold text-[#2A1C12]">
                Your basket is empty
              </p>
              <p className="mt-1 text-sm text-[#6B4F3A]">
                Pick some fresh Podis, Pachadis, or homemade treats to begin.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {cartItems.map((item) => (
                <div
                  key={`${item.productId}-${item.weight}`}
                  className="flex gap-3 rounded-2xl border border-[#EADBC8] bg-white p-3"
                >
                  <img
                    src={item.image_url || FALLBACK_FOOD_SVG}
                    alt={item.name}
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_FOOD_SVG;
                    }}
                    className="h-20 w-20 shrink-0 rounded-xl object-cover bg-[#F7EDE0]"
                  />
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-[#2A1C12] leading-tight">
                          {item.name}
                        </h4>
                        <span className="text-xs text-[#8C6D56]">
                          Pack: {item.weight} · {formatINR(item.price)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId, item.weight)}
                        aria-label="Remove item"
                        className="rounded-lg p-1 text-[#8C6D56] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-lg border border-[#EADBC8] bg-[#FFFBF5]">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(
                              item.productId,
                              item.weight,
                              item.quantity - 1
                            )
                          }
                          className="p-1.5 text-[#5A3D28] hover:text-[#B43B1B]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQty(
                              item.productId,
                              item.weight,
                              item.quantity + 1
                            )
                          }
                          className="p-1.5 text-[#5A3D28] hover:text-[#B43B1B]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-bold text-[#2A1C12]">
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="border-t border-[#EADBC8] bg-white p-5">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6B4F3A]">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6B4F3A]">
                <span>Delivery</span>
                <span>
                  {shippingFee === 0 ? (
                    <span className="font-semibold text-[#2E5A36]">FREE</span>
                  ) : (
                    formatINR(shippingFee)
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#F4EAE0] pt-2 text-base font-bold text-[#2A1C12]">
                <span>Total</span>
                <span>{formatINR(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B43B1B] px-5 py-3.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#932D12]"
            >
              Proceed to Checkout
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
