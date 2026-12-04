import React, { useState } from 'react';
import { ShieldCheck, Smartphone, CreditCard, Building2, X, Loader2 } from 'lucide-react';
import { formatINR } from '../../../../packages/shared/api.js';

export default function TestGatewayModal({
  paymentSession,
  customer,
  onSuccess,
  onCancel,
}) {
  const [tab, setTab] = useState('upi');
  const [upiId, setUpiId] = useState('customer@okaxis');
  const [processing, setProcessing] = useState(false);

  const handlePay = async () => {
    setProcessing(true);
    setTimeout(() => {
      const randomPayId = `pay_test_${Math.random().toString(16).slice(2, 12)}`;
      onSuccess({
        gatewayOrderId: paymentSession.gatewayOrderId,
        gatewayPaymentId: randomPayId,
        signature: 'sandbox_verified',
        mode: 'test_gateway',
      });
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#1D3557] px-5 py-4 text-white">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-blue-200">
              <ShieldCheck className="h-4 w-4" />
              Razorpay Test Sandbox
            </div>
            <div className="mt-0.5 text-lg font-bold">
              {formatINR(paymentSession.amountPaise / 100)}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            className="rounded-lg p-1 text-blue-100 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <div className="mb-4 rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-900">
            Test Mode Active: Add live <code>RAZORPAY_KEY_ID</code> in{' '}
            <code>.env</code> anytime to switch to live Razorpay Checkout.
          </div>

          <div className="mb-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTab('upi')}
              className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-semibold ${
                tab === 'upi'
                  ? 'border-[#1D3557] bg-blue-50 text-[#1D3557]'
                  : 'border-stone-200 text-stone-600'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              UPI / QR
            </button>
            <button
              type="button"
              onClick={() => setTab('card')}
              className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-semibold ${
                tab === 'card'
                  ? 'border-[#1D3557] bg-blue-50 text-[#1D3557]'
                  : 'border-stone-200 text-stone-600'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Card
            </button>
            <button
              type="button"
              onClick={() => setTab('netbanking')}
              className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-xs font-semibold ${
                tab === 'netbanking'
                  ? 'border-[#1D3557] bg-blue-50 text-[#1D3557]'
                  : 'border-stone-200 text-stone-600'
              }`}
            >
              <Building2 className="h-4 w-4" />
              NetBanking
            </button>
          </div>

          {tab === 'upi' && (
            <div className="space-y-2 rounded-xl border border-stone-200 p-3">
              <label className="block text-xs font-semibold text-stone-600">
                UPI ID (GPay / PhonePe / Paytm)
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          {tab === 'card' && (
            <div className="space-y-2 rounded-xl border border-stone-200 p-3 text-xs text-stone-600">
              <div className="font-semibold text-stone-800">
                Test Card Pre-filled
              </div>
              <div>Card: •••• •••• •••• 1111 · Exp: 12/29 · CVV: 123</div>
            </div>
          )}

          {tab === 'netbanking' && (
            <div className="space-y-2 rounded-xl border border-stone-200 p-3 text-xs text-stone-600">
              <div className="font-semibold text-stone-800">
                HDFC / ICICI / SBI Test Bank
              </div>
              <div>Instant sandbox authorization enabled.</div>
            </div>
          )}

          <div className="mt-4 text-xs text-stone-500">
            Paying as {customer.customer_name} ({customer.customer_phone})
          </div>

          <button
            type="button"
            onClick={handlePay}
            disabled={processing}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D3557] py-3 text-sm font-bold text-white hover:bg-[#152843] disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Authorizing Payment...
              </>
            ) : (
              `Pay ${formatINR(paymentSession.amountPaise / 100)} Now`
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
