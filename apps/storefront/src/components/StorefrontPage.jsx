import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { formatINR } from '../../../../packages/shared/api.js';
import ProductCard from './ProductCard.jsx';
import ProductModal from './ProductModal.jsx';
import CartDrawer from './CartDrawer.jsx';
import CheckoutModal from './CheckoutModal.jsx';
import OrderSuccessModal from './OrderSuccessModal.jsx';

const CATEGORIES = ['All', 'Podis', 'Pachadis', 'Snacks & Sweets'];

export default function StorefrontPage({ products, storeInfo }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartItems, setCartItems] = useState([]);
  const [inspected, setInspected] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderResult, setOrderResult] = useState(null);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const catMatch =
        selectedCategory === 'All' || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const searchMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.ingredients.toLowerCase().includes(q);
      return catMatch && searchMatch;
    });
  }, [products, selectedCategory, searchQuery]);

  const handleAddToCart = (product, variant, qty = 1) => {
    setCartItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === product.id && i.weight === variant.weight
      );
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: item.quantity + qty } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          image_url: product.image_url,
          weight: variant.weight,
          price: variant.price,
          quantity: qty,
        },
      ];
    });
  };

  const handleUpdateQty = (productId, weight, nextQty) => {
    if (nextQty <= 0) {
      setCartItems((prev) =>
        prev.filter((i) => !(i.productId === productId && i.weight === weight))
      );
      return;
    }
    setCartItems((prev) =>
      prev.map((i) =>
        i.productId === productId && i.weight === weight
          ? { ...i, quantity: nextQty }
          : i
      )
    );
  };

  const handleRemoveItem = (productId, weight) => {
    setCartItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.weight === weight))
    );
  };

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cartItems.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0
  );

  return (
    <div className="min-h-screen bg-[#FFFBF5]">
      <header className="sticky top-0 z-30 border-b border-[#EADBC8] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#B43B1B] text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-bold text-[#2A1C12]">
                {storeInfo?.store_name || "Amma's Pantry"}
              </span>
              <div className="hidden text-[11px] font-medium text-[#8C6D56] sm:block">
                Fresh Podis · Sun-Cured Pachadis · Homemade Sweets
              </div>
            </div>
          </div>

          <div className="hidden max-w-xs flex-1 sm:block">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C6D56]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search podi, avakaya, gongura..."
                className="w-full rounded-xl border border-[#EADBC8] bg-[#FFFBF5] py-2 pl-9 pr-3 text-sm outline-none focus:border-[#B43B1B]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B43B1B] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#932D12]"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{cartCount}</span>
            {cartSubtotal > 0 && (
              <span className="hidden border-l border-white/30 pl-2 sm:inline">
                {formatINR(cartSubtotal)}
              </span>
            )}
          </button>
        </div>
      </header>

      <section className="border-b border-[#EADBC8] bg-gradient-to-br from-[#FFF4E6] via-[#FFFBF5] to-[#FCE8D5]">
        <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-bold text-[#B43B1B] shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Small-Batch · Zero Preservatives · Cold-Pressed Oils
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-[#2A1C12] sm:text-5xl">
              Authentic Homemade Podis & Sun-Cured Pachadis
            </h1>
            <p className="mt-3 text-base leading-relaxed text-[#6B4F3A]">
              {storeInfo?.tagline ||
                'Handcrafted Podis, Sun-Cured Pachadis & Traditional Kitchen Treasures — packed fresh to order and delivered to your doorstep.'}
            </p>

            <div className="mt-6 flex flex-wrap gap-4 text-xs font-semibold text-[#5A3D28]">
              <div className="flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-[#B43B1B]" />
                Free Delivery over {formatINR(storeInfo?.free_shipping_above ?? 799)}
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#2E5A36]" />
                UPI, Cards & Cash on Delivery
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-4 sm:hidden">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C6D56]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search podi, avakaya, gongura..."
              className="w-full rounded-xl border border-[#EADBC8] bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#B43B1B]"
            />
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#2A1C12] text-white shadow-xs'
                      : 'border border-[#EADBC8] bg-white text-[#5A3D28] hover:bg-[#FFF7ED]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
          <span className="text-xs font-medium text-[#8C6D56]">
            Showing {filteredProducts.length} items
          </span>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-[#EADBC8] bg-white p-12 text-center">
            <p className="font-display text-lg font-bold text-[#2A1C12]">
              No matching food items found
            </p>
            <p className="mt-1 text-sm text-[#6B4F3A]">
              Try clearing your search or choosing another category.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                cartItems={cartItems}
                onAddToCart={handleAddToCart}
                onUpdateQty={handleUpdateQty}
                onInspect={(p, weight) => setInspected({ product: p, weight })}
              />
            ))}
          </div>
        )}
      </main>

      {cartCount > 0 && !cartOpen && !checkoutOpen && (
        <div className="fixed bottom-4 left-1/2 z-20 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 sm:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#B43B1B] px-5 py-3.5 text-sm font-bold text-white shadow-xl"
          >
            <span>
              {cartCount} {cartCount === 1 ? 'item' : 'items'} in basket
            </span>
            <span>View Basket · {formatINR(cartSubtotal)} →</span>
          </button>
        </div>
      )}

      {inspected && (
        <ProductModal
          product={inspected.product}
          initialWeight={inspected.weight}
          onClose={() => setInspected(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cartItems={cartItems}
        storeInfo={storeInfo}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cartItems={cartItems}
        storeInfo={storeInfo}
        onOrderComplete={(result) => {
          setCheckoutOpen(false);
          setCartItems([]);
          setOrderResult(result);
        }}
      />

      <OrderSuccessModal
        orderResult={orderResult}
        onClose={() => setOrderResult(null)}
      />
    </div>
  );
}
