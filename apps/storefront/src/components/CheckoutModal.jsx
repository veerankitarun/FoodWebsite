import React, { useState } from 'react';
import { X, CreditCard, Banknote, Lock, Loader2 } from 'lucide-react';
import { apiRequest, formatINR } from '../../../../packages/shared/api.js';
import TestGatewayModal from './TestGatewayModal.jsx';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutModal({
  isOpen,
  onClose,
  cartItems,
  storeInfo,
  onOrderComplete,
}) {
  const [form, setForm] = useState({
    customer_name: '',
    customer_phone: '',
    customer_email: '',
    shipping_address: '',
    city: '',
    pincode: '',
    notes: '',
    payment_method: 'razorpay',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [testGatewaySession, setTestGatewaySession] = useState(null);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const freeAbove = storeInfo?.free_shipping_above ?? 799;
  const baseShipping = storeInfo?.shipping_fee ?? 60;
  const shippingFee = subtotal >= freeAbove ? 0 : baseShipping;
  const total = subtotal + shippingFee;

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const verifyPayment = async (orderId, gatewayPayload) => {
    setLoading(true);
    setError('');
    try {
      const result = await apiRequest('/api/checkout/verify-payment', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          ...gatewayPayload,
        }),
      });
      setTestGatewaySession(null);
      onOrderComplete(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const payload = {
        ...form,
        items: cartItems.map((i) => ({
          productId: i.productId,
          weight: i.weight,
          quantity: i.quantity,
        })),
      };

      const data = await apiRequest('/api/checkout/create-order', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (data.mode === 'cod') {
        onOrderComplete(data);
        return;
      }

      if (data.mode === 'razorpay') {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          throw new Error('Could not load Razorpay checkout. Please try again.');
        }

        const rzp = new window.Razorpay({
          key: data.keyId,
          amount: data.amountPaise,
          currency: data.currency,
          name: storeInfo?.store_name || "Amma's Pantry",
          description: `Order #${data.order.order_number}`,
          order_id: data.gatewayOrderId,
          prefill: {
            name: form.customer_name,
            email: form.customer_email,
            contact: form.customer_phone,
          },
          theme: { color: '#B43B1B' },
          handler: (response) => {
            verifyPayment(data.order.id, {
              gatewayOrderId: response.razorpay_order_id,
              gatewayPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
              mode: 'razorpay',
            });
          },
          modal: {
            ondismiss: () => setLoading(false),
          },
        });
        rzp.open();
        return;
      }

      setTestGatewaySession(data);
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#EADBC8] bg-[#FFFBF5] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EADBC8] bg-white px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#2A1C12]">
              Quick Checkout
            </h2>
            <p className="text-xs text-[#6B4F3A]">
              No account needed — enter your delivery address and pay securely.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#5A3D28] hover:bg-[#F7EDE0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-6 p-6 md:grid-cols-5">
          <div className="space-y-4 md:col-span-3">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  Full Name *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Lakshmi Narayana"
                  value={form.customer_name}
                  onChange={(e) => updateField('customer_name', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  Mobile Number *
                </label>
                <input
                  required
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={form.customer_phone}
                  onChange={(e) => updateField('customer_phone', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  Email Address *
                </label>
                <input
                  required
                  type="email"
                  placeholder="you@example.com"
                  value={form.customer_email}
                  onChange={(e) => updateField('customer_email', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  Delivery Address *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="House/Flat No., Street, Landmark"
                  value={form.shipping_address}
                  onChange={(e) =>
                    updateField('shipping_address', e.target.value)
                  }
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  City *
                </label>
                <input
                  required
                  type="text"
                  placeholder="Hyderabad / Vijayawada"
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  PIN Code *
                </label>
                <input
                  required
                  type="text"
                  placeholder="500001"
                  value={form.pincode}
                  onChange={(e) => updateField('pincode', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#5A3D28]">
                  Kitchen Note (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Less spicy, pack separately for travel"
                  value={form.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  className="w-full rounded-xl border border-[#EADBC8] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#B43B1B]"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
                Payment Method
              </label>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => updateField('payment_method', 'razorpay')}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                    form.payment_method === 'razorpay'
                      ? 'border-[#B43B1B] bg-[#FFF2EC]'
                      : 'border-[#EADBC8] bg-white'
                  }`}
                >
                  <CreditCard className="h-5 w-5 shrink-0 text-[#B43B1B]" />
                  <div>
                    <div className="text-sm font-bold text-[#2A1C12]">
                      UPI / Card / NetBanking
                    </div>
                    <div className="text-[11px] text-[#6B4F3A]">
                      Instant Razorpay Checkout
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updateField('payment_method', 'cod')}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                    form.payment_method === 'cod'
                      ? 'border-[#B43B1B] bg-[#FFF2EC]'
                      : 'border-[#EADBC8] bg-white'
                  }`}
                >
                  <Banknote className="h-5 w-5 shrink-0 text-[#2E5A36]" />
                  <div>
                    <div className="text-sm font-bold text-[#2A1C12]">
                      Cash on Delivery
                    </div>
                    <div className="text-[11px] text-[#6B4F3A]">
                      Pay when jar arrives
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col rounded-2xl border border-[#EADBC8] bg-white p-5 md:col-span-2">
            <h3 className="font-display text-lg font-bold text-[#2A1C12]">
              Order Summary
            </h3>
            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto text-sm">
              {cartItems.map((item) => (
                <div
                  key={`${item.productId}-${item.weight}`}
                  className="flex justify-between gap-2 text-[#4E3727]"
                >
                  <span>
                    {item.name} ({item.weight}) × {item.quantity}
                  </span>
                  <span className="shrink-0 font-semibold">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-[#F4EAE0] pt-3 text-sm">
              <div className="flex justify-between text-[#6B4F3A]">
                <span>Subtotal</span>
                <span>{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6B4F3A]">
                <span>Shipping</span>
                <span>
                  {shippingFee === 0 ? 'FREE' : formatINR(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#F4EAE0] pt-2 text-lg font-bold text-[#2A1C12]">
                <span>Total</span>
                <span>{formatINR(total)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#B43B1B] px-5 py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#932D12] disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  {form.payment_method === 'cod'
                    ? `Place Order (${formatINR(total)})`
                    : `Pay ${formatINR(total)}`}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {testGatewaySession && (
        <TestGatewayModal
          paymentSession={testGatewaySession}
          customer={form}
          onCancel={() => setTestGatewaySession(null)}
          onSuccess={(gatewayPayload) =>
            verifyPayment(testGatewaySession.order.id, gatewayPayload)
          }
        />
      )}
    </div>
  );
}
