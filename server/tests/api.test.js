import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createDatabase } from '../db.js';
import { createApp } from '../app.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'foodstore-test-'));
  const db = createDatabase(':memory:');
  const app = createApp(db, { uploadsDir: path.join(tmpDir, 'uploads') });
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        db,
        close: () =>
          new Promise((res) => {
            server.close(() => {
              db.close();
              fs.rmSync(tmpDir, { recursive: true, force: true });
              res();
            });
          }),
      });
    });
  });
}

test('Catalog, RBAC auth, image upload, product CRUD, checkout, webhook & idempotent alerts', async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_123';
  const ctx = await startTestServer();
  try {
    // 1. Seeded catalog
    const prodRes = await fetch(`${ctx.baseUrl}/api/products`);
    assert.equal(prodRes.status, 200);
    const products = await prodRes.json();
    assert.ok(products.length >= 13);
    for (const requiredName of [
      'Idly Karam',
      'Munagaku Karam',
      'Karivepaku Podi',
      'Palli Karam Podi',
      'Kobbari Velluli Karam',
    ]) {
      assert.ok(
        products.some((p) => p.name === requiredName),
        `Expected ${requiredName} in catalog`
      );
    }

    // 2. Protected admin route rejects unauthenticated requests & sets noindex
    const unauthRes = await fetch(`${ctx.baseUrl}/api/admin/products`);
    assert.equal(unauthRes.status, 401);
    assert.equal(unauthRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // 3. Owner login succeeds with DB-backed revocable session
    const ownerEmail = (process.env.OWNER_EMAIL || 'owner@ammapantry.in').toLowerCase();
    const ownerLogin = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: ownerEmail,
        password: process.env.ADMIN_PASSWORD || 'AmmaPantry@2026',
      }),
    });
    assert.equal(ownerLogin.status, 200);
    const ownerCookie = (ownerLogin.headers.get('set-cookie') || '').split(';')[0];
    assert.ok(ownerCookie.includes('admin_session='));

    // 4. Image upload & product create
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    const form = new FormData();
    form.append('image', new Blob([pngBytes], { type: 'image/png' }), 'test-podi.png');
    const uploadRes = await fetch(`${ctx.baseUrl}/api/admin/upload`, {
      method: 'POST',
      headers: { Cookie: ownerCookie },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadJson = await uploadRes.json();

    const createProdRes = await fetch(`${ctx.baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        name: 'Nalla Karam Podi',
        category: 'Podis',
        description: 'Fiery Guntur chilli garlic podi',
        spice_level: 'Spicy',
        image_url: uploadJson.imageUrl,
        variants: [{ weight: '250g', price: 320 }],
      }),
    });
    assert.equal(createProdRes.status, 201);
    const createdProd = await createProdRes.json();

    // 5. Owner creates a 'staff' user and tests RBAC enforcement
    const createStaffRes = await fetch(`${ctx.baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        name: 'Kitchen Packer',
        email: 'packer@ammapantry.in',
        role: 'staff',
        password: 'StaffPassword@123',
      }),
    });
    assert.equal(createStaffRes.status, 201);

    const staffLogin = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'packer@ammapantry.in',
        password: 'StaffPassword@123',
      }),
    });
    assert.equal(staffLogin.status, 200);
    const staffCookie = (staffLogin.headers.get('set-cookie') || '').split(';')[0];

    // Staff can read orders, but is forbidden (403) from creating products or viewing audit logs
    const staffOrdersRes = await fetch(`${ctx.baseUrl}/api/admin/orders`, {
      headers: { Cookie: staffCookie },
    });
    assert.equal(staffOrdersRes.status, 200);

    const staffCreateProd = await fetch(`${ctx.baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staffCookie },
      body: JSON.stringify({
        name: 'Unauthorized Item',
        category: 'Podis',
        variants: [{ weight: '100g', price: 100 }],
      }),
    });
    assert.equal(staffCreateProd.status, 403);

    // 6. Checkout create-order + Razorpay Webhook triggers idempotent notifications
    const orderRes = await fetch(`${ctx.baseUrl}/api/checkout/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Ravi Kumar',
        customer_phone: '+919999988888',
        customer_email: 'ravi@example.com',
        shipping_address: '12 Jubilee Hills',
        city: 'Hyderabad',
        pincode: '500033',
        payment_method: 'razorpay',
        items: [{ productId: createdProd.id, weight: '250g', quantity: 2 }],
      }),
    });
    assert.equal(orderRes.status, 201);
    const checkoutData = await orderRes.json();

    // Simulate Razorpay payment.captured webhook
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_webhook_999',
            order_id: checkoutData.gatewayOrderId,
          },
        },
      },
    });
    const webhookSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(webhookPayload)
      .digest('hex');

    const webhookRes = await fetch(`${ctx.baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': webhookSig,
      },
      body: webhookPayload,
    });
    assert.equal(webhookRes.status, 200);

    // Duplicate verify-payment after webhook must NOT send duplicate SMS/emails
    const verifyRes = await fetch(`${ctx.baseUrl}/api/checkout/verify-payment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: checkoutData.order.id,
        gatewayOrderId: checkoutData.gatewayOrderId,
        gatewayPaymentId: 'pay_test_123456',
        signature: 'sandbox_verified',
        mode: 'test_gateway',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.notifications.length, 0);

    const notifRes = await fetch(`${ctx.baseUrl}/api/admin/notifications`, {
      headers: { Cookie: ownerCookie },
    });
    const notifLogs = await notifRes.json();
    // Exactly 3 logs from webhook: 1 owner SMS + 1 owner email + 1 customer email
    assert.equal(notifLogs.length, 3);

    // 7. Audit logs captured owner actions
    const auditRes = await fetch(`${ctx.baseUrl}/api/admin/audit-logs`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditLogs = await auditRes.json();
    assert.ok(auditLogs.some((l) => l.action === 'PRODUCT_CREATE'));
    assert.ok(auditLogs.some((l) => l.action === 'STAFF_CREATE'));

    // 8. Logout revokes DB session immediately
    await fetch(`${ctx.baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Cookie: ownerCookie },
    });
    const afterLogout = await fetch(`${ctx.baseUrl}/api/admin/audit-logs`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await ctx.close();
  }
});

test('Rate limiter locks IP after 5 failed admin login attempts', async () => {
  const ctx = await startTestServer();
  try {
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${ctx.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'owner@ammapantry.in', password: 'bad' }),
      });
      assert.equal(res.status, 401);
    }
    const lockedRes = await fetch(`${ctx.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'owner@ammapantry.in',
        password: process.env.ADMIN_PASSWORD || 'AmmaPantry@2026',
      }),
    });
    assert.equal(lockedRes.status, 429);
  } finally {
    await ctx.close();
  }
});
