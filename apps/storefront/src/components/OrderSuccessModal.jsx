import React from 'react';
import { CheckCircle2, MessageSquare, Mail, X } from 'lucide-react';
import { formatINR } from '../../../../packages/shared/api.js';

export default function OrderSuccessModal({ orderResult, onClose }) {
  if (!orderResult) return null;
  const { order, notifications = [] } = orderResult;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#EADBC8] bg-[#FFFBF5] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-[#5A3D28] hover:bg-[#F7EDE0]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="font-display text-2xl font-bold text-[#2A1C12]">
            Order Placed Successfully!
          </h2>
          <p className="mt-1 text-sm text-[#6B4F3A]">
            Order ID: <strong className="text-[#2A1C12]">#{order.order_number}</strong>
          </p>
        </div>

        <div className="mt-5 rounded-2xl border border-[#EADBC8] bg-white p-4 text-sm">
          <div className="mb-2 flex items-center justify-between border-b border-[#F4EAE0] pb-2">
            <span className="font-semibold text-[#5A3D28]">Payment Status</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                order.payment_status === 'paid'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {order.payment_status === 'paid' ? 'Paid Online' : 'Cash on Delivery'}
            </span>
          </div>
          <div className="space-y-1.5">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between text-[#4E3727]">
                <span>
                  {item.name} ({item.weight}) × {item.quantity}
                </span>
                <span className="font-semibold">{formatINR(item.line_total)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between border-t border-[#F4EAE0] pt-2 text-base font-bold text-[#2A1C12]">
            <span>Total</span>
            <span>{formatINR(order.total_amount)}</span>
          </div>
        </div>

        {notifications.length > 0 && (
          <div className="mt-4 rounded-2xl border border-[#EADBC8] bg-[#FFF7ED] p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[#8C6D56]">
              Instant Alerts Triggered
            </div>
            <div className="space-y-2">
              {notifications.map((n, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 text-xs text-[#4E3727]"
                >
                  <div className="flex items-center gap-2">
                    {n.channel === 'sms' ? (
                      <MessageSquare className="h-4 w-4 text-[#B43B1B]" />
                    ) : (
                      <Mail className="h-4 w-4 text-[#B43B1B]" />
                    )}
                    <span>
                      {n.channel.toUpperCase()} → <strong>{n.recipient}</strong>
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                      n.status === 'sent'
                        ? 'bg-emerald-100 text-emerald-800'
                        : n.status === 'simulated'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-red-100 text-red-800'
                    }`}
                  >
                    {n.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-[#B43B1B] py-3 text-sm font-bold text-white hover:bg-[#932D12]"
        >
          Continue Shopping
        </button>
      </div>
    </div>
  );
}
