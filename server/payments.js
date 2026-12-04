import crypto from 'node:crypto';
import Razorpay from 'razorpay';

export function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export async function createGatewayOrder({ amountInr, receipt }) {
  if (isRazorpayConfigured()) {
    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const rzpOrder = await razorpay.orders.create({
      amount: Math.round(amountInr * 100),
      currency: 'INR',
      receipt,
    });

    return {
      mode: 'razorpay',
      keyId: process.env.RAZORPAY_KEY_ID,
      gatewayOrderId: rzpOrder.id,
      amountPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
    };
  }

  const testOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
  return {
    mode: 'test_gateway',
    keyId: 'rzp_test_sandbox',
    gatewayOrderId: testOrderId,
    amountPaise: Math.round(amountInr * 100),
    currency: 'INR',
  };
}

export function verifyGatewaySignature({
  mode,
  gatewayOrderId,
  gatewayPaymentId,
  signature,
}) {
  if (mode === 'razorpay') {
    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${gatewayOrderId}|${gatewayPaymentId}`)
      .digest('hex');
    const sigBuf = Buffer.from(String(signature || ''));
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  return (
    String(gatewayOrderId || '').startsWith('order_test_') &&
    String(gatewayPaymentId || '').startsWith('pay_test_')
  );
}

export function verifyWebhookSignature(rawBodyBuffer, signatureHeader) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!webhookSecret || !signatureHeader || !rawBodyBuffer) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBodyBuffer)
    .digest('hex');

  const sigBuf = Buffer.from(String(signatureHeader));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
