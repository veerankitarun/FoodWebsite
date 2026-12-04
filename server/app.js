import express from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatOrder,
  formatProduct,
  getSettingsMap,
  recordAuditLog,
} from './db.js';
import {
  clearFailedAttempts,
  clearSessionCookie,
  createAdminSession,
  getAuthenticatedAdmin,
  getRateLimitState,
  hashPassword,
  recordFailedAttempt,
  requireAdmin,
  revokeOtherSessions,
  revokeSession,
  setSessionCookie,
  verifyPassword,
} from './auth.js';
import {
  createGatewayOrder,
  isRazorpayConfigured,
  verifyGatewaySignature,
  verifyWebhookSignature,
} from './payments.js';
import { sendOrderNotifications } from './notifications.js';

const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const VALID_ROLES = ['owner', 'manager', 'staff'];

function slugify(name) {
  return (
    String(name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'food-item'
  );
}

function generateOrderNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `AP-${datePart}-${randPart}`;
}

export function createApp(db, options = {}) {
  const uploadsDir =
    options.uploadsDir || path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const app = express();

  // Security headers across all responses
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/admin')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  // Explicit CORS allowlist for split Storefront & Admin origins
  const allowedOrigins = new Set(
    [
      process.env.STOREFRONT_ORIGIN,
      process.env.ADMIN_ORIGIN,
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:3001',
      'http://admin.localhost:3001',
    ].filter(Boolean)
  );

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PUT,PATCH,DELETE,OPTIONS'
      );
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // Razorpay Webhook MUST receive exact raw JSON bytes before express.json() parses body
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      try {
        const sig = req.get('x-razorpay-signature');
        if (!verifyWebhookSignature(req.body, sig)) {
          return res.status(400).json({ error: 'Invalid webhook signature' });
        }

        const event = JSON.parse(req.body.toString('utf8'));
        const paymentEntity = event?.payload?.payment?.entity;
        const gatewayOrderId = paymentEntity?.order_id;
        const gatewayPaymentId = paymentEntity?.id;

        if (!gatewayOrderId) {
          return res.json({ received: true, ignored: true });
        }

        const orderRow = db
          .prepare('SELECT * FROM orders WHERE razorpay_order_id = ?')
          .get(gatewayOrderId);

        if (!orderRow) {
          return res.json({ received: true, unknownOrder: true });
        }

        if (event.event === 'payment.captured' || event.event === 'order.paid') {
          db.prepare(
            `UPDATE orders
             SET payment_status = 'paid',
                 razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id),
                 order_status = CASE WHEN order_status = 'placed' THEN 'confirmed' ELSE order_status END
             WHERE id = ?`
          ).run(String(gatewayPaymentId || ''), orderRow.id);

          const updatedOrder = formatOrder(
            db.prepare('SELECT * FROM orders WHERE id = ?').get(orderRow.id)
          );
          await sendOrderNotifications(db, updatedOrder);
        } else if (event.event === 'payment.failed') {
          db.prepare(
            "UPDATE orders SET payment_status = 'failed' WHERE id = ? AND payment_status = 'pending'"
          ).run(orderRow.id);
        }

        res.json({ received: true });
      } catch (err) {
        console.error('Webhook error:', err);
        res.status(500).json({ error: 'Webhook processing error' });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use('/uploads', express.static(uploadsDir));

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_IMAGE_EXT.has(ext) ? ext : '.jpg';
      const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
      cb(null, unique);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (ALLOWED_IMAGE_MIME.has(file.mimetype) && ALLOWED_IMAGE_EXT.has(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Only JPG, PNG, WEBP, or GIF images up to 5MB are allowed'));
      }
    },
  });

  // ── Public Storefront Routes ─────────────────────────────────────────────────

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      architecture: 'split-storefront-admin',
      razorpayConfigured: isRazorpayConfigured(),
      webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      smsConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID &&
          process.env.TWILIO_AUTH_TOKEN &&
          process.env.TWILIO_FROM_NUMBER
      ),
      emailConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
    });
  });

  app.get('/api/store', (_req, res) => {
    const s = getSettingsMap(db);
    res.json({
      store_name: s.store_name || "Amma's Pantry",
      tagline: s.tagline || '',
      free_shipping_above: Number(s.free_shipping_above || 799),
      shipping_fee: Number(s.shipping_fee || 60),
      razorpay_configured: isRazorpayConfigured(),
    });
  });

  app.get('/api/products', (req, res) => {
    const { category, search } = req.query;
    let sql = 'SELECT * FROM products WHERE in_stock = 1';
    const params = [];

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(String(category));
    }

    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      sql += ' AND (name LIKE ? OR description LIKE ? OR ingredients LIKE ?)';
      params.push(q, q, q);
    }

    sql += ' ORDER BY is_featured DESC, id DESC';
    const rows = db.prepare(sql).all(...params);
    res.json(rows.map(formatProduct));
  });

  app.get('/api/products/:id', (req, res) => {
    const row = db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'Product not found' });
    res.json(formatProduct(row));
  });

  app.post('/api/checkout/create-order', async (req, res) => {
    try {
      const {
        customer_name,
        customer_phone,
        customer_email,
        shipping_address,
        city,
        pincode,
        notes = '',
        payment_method = 'razorpay',
        items = [],
      } = req.body || {};

      if (
        !customer_name?.trim() ||
        !customer_phone?.trim() ||
        !customer_email?.trim() ||
        !shipping_address?.trim() ||
        !city?.trim() ||
        !pincode?.trim()
      ) {
        return res
          .status(400)
          .json({ error: 'Please fill in all required delivery details.' });
      }

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Your cart is empty.' });
      }

      if (!['razorpay', 'cod'].includes(payment_method)) {
        return res.status(400).json({ error: 'Unsupported payment method.' });
      }

      const verifiedItems = [];
      let subtotal = 0;

      const getProduct = db.prepare('SELECT * FROM products WHERE id = ?');
      for (const reqItem of items) {
        const productRow = getProduct.get(Number(reqItem.productId));
        if (!productRow || !productRow.in_stock) {
          return res.status(400).json({
            error: `Product #${reqItem.productId} is unavailable.`,
          });
        }
        const product = formatProduct(productRow);
        const variant = product.variants.find(
          (v) => v.weight === String(reqItem.weight)
        );
        if (!variant) {
          return res.status(400).json({
            error: `Invalid pack weight "${reqItem.weight}" for ${product.name}.`,
          });
        }
        const qty = Math.max(
          1,
          Math.min(50, Math.floor(Number(reqItem.quantity) || 1))
        );
        const lineTotal = variant.price * qty;
        subtotal += lineTotal;
        verifiedItems.push({
          productId: product.id,
          name: product.name,
          image_url: product.image_url,
          weight: variant.weight,
          unit_price: variant.price,
          quantity: qty,
          line_total: lineTotal,
        });
      }

      const settings = getSettingsMap(db);
      const freeAbove = Number(settings.free_shipping_above || 799);
      const baseShipping = Number(settings.shipping_fee || 60);
      const shippingFee = subtotal >= freeAbove ? 0 : baseShipping;
      const totalAmount = subtotal + shippingFee;
      const orderNumber = generateOrderNumber();

      let gateway = null;
      let storedMethod = payment_method;
      if (payment_method === 'razorpay') {
        gateway = await createGatewayOrder({
          amountInr: totalAmount,
          receipt: orderNumber,
        });
        storedMethod = gateway.mode;
      }

      const insertResult = db
        .prepare(
          `INSERT INTO orders (
            order_number, customer_name, customer_phone, customer_email,
            shipping_address, city, pincode, notes, items_json,
            subtotal, shipping_fee, total_amount, payment_method,
            payment_status, razorpay_order_id, order_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'placed')`
        )
        .run(
          orderNumber,
          customer_name.trim(),
          customer_phone.trim(),
          customer_email.trim(),
          shipping_address.trim(),
          city.trim(),
          pincode.trim(),
          String(notes || '').trim(),
          JSON.stringify(verifiedItems),
          subtotal,
          shippingFee,
          totalAmount,
          storedMethod,
          gateway ? gateway.gatewayOrderId : ''
        );

      const orderRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(insertResult.lastInsertRowid);
      const order = formatOrder(orderRow);

      if (payment_method === 'cod') {
        const notifications = await sendOrderNotifications(db, order);
        return res.status(201).json({
          mode: 'cod',
          order,
          notifications,
        });
      }

      res.status(201).json({
        mode: gateway.mode,
        keyId: gateway.keyId,
        gatewayOrderId: gateway.gatewayOrderId,
        amountPaise: gateway.amountPaise,
        currency: gateway.currency,
        order,
      });
    } catch (err) {
      console.error('Checkout create-order error:', err);
      res.status(500).json({ error: 'Unable to create order. Please try again.' });
    }
  });

  app.post('/api/checkout/verify-payment', async (req, res) => {
    try {
      const { orderId, gatewayOrderId, gatewayPaymentId, signature, mode } =
        req.body || {};

      const orderRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(Number(orderId));

      if (!orderRow) {
        return res.status(404).json({ error: 'Order not found.' });
      }

      if (orderRow.razorpay_order_id !== String(gatewayOrderId || '')) {
        return res.status(400).json({ error: 'Order ID mismatch.' });
      }

      const effectiveMode =
        mode === 'razorpay' && isRazorpayConfigured()
          ? 'razorpay'
          : orderRow.payment_method;

      const isValid = verifyGatewaySignature({
        mode: effectiveMode,
        gatewayOrderId,
        gatewayPaymentId,
        signature,
      });

      if (!isValid) {
        db.prepare("UPDATE orders SET payment_status = 'failed' WHERE id = ?").run(
          orderRow.id
        );
        return res
          .status(400)
          .json({ error: 'Payment signature verification failed.' });
      }

      db.prepare(
        `UPDATE orders
         SET payment_status = 'paid',
             razorpay_payment_id = ?,
             order_status = 'confirmed'
         WHERE id = ?`
      ).run(String(gatewayPaymentId || ''), orderRow.id);

      const updatedRow = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderRow.id);
      const updatedOrder = formatOrder(updatedRow);
      const notifications = await sendOrderNotifications(db, updatedOrder);

      res.json({
        verified: true,
        order: updatedOrder,
        notifications,
      });
    } catch (err) {
      console.error('Payment verify error:', err);
      res.status(500).json({ error: 'Payment verification error.' });
    }
  });

  app.get('/api/orders/:orderNumber', (req, res) => {
    const row = db
      .prepare('SELECT * FROM orders WHERE order_number = ?')
      .get(String(req.params.orderNumber));
    if (!row) return res.status(404).json({ error: 'Order not found.' });
    res.json(formatOrder(row));
  });

  // ── Admin Auth Routes ────────────────────────────────────────────────────────

  app.get('/api/admin/session', (req, res) => {
    const actor = getAuthenticatedAdmin(db, req);
    if (!actor) {
      return res.json({ authenticated: false, user: null });
    }
    res.json({
      authenticated: true,
      user: { id: actor.id, email: actor.email, name: actor.name, role: actor.role },
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const limitState = getRateLimitState(ip);
    if (limitState.blocked) {
      res.set('Retry-After', String(limitState.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many failed attempts. Try again in ${Math.ceil(
          limitState.retryAfterSeconds / 60
        )} minutes.`,
      });
    }

    const { email, password } = req.body || {};
    const normalizedEmail = String(email || '').trim().toLowerCase();

    const user = normalizedEmail
      ? db
          .prepare('SELECT * FROM admin_users WHERE email = ? AND is_active = 1')
          .get(normalizedEmail)
      : db
          .prepare(
            "SELECT * FROM admin_users WHERE role = 'owner' AND is_active = 1 ORDER BY id ASC LIMIT 1"
          )
          .get();

    if (!user || !password || !verifyPassword(password, user.password_hash)) {
      const nextLimit = recordFailedAttempt(ip);
      recordAuditLog(db, {
        actor: { id: user?.id ?? null, email: normalizedEmail || 'unknown', role: 'anonymous' },
        action: 'LOGIN_FAILED',
        ipAddress: ip,
      });
      return res.status(401).json({
        error: nextLimit.blocked
          ? 'Too many failed attempts. Account temporarily locked for 15 minutes.'
          : `Invalid email or password. ${nextLimit.remainingAttempts} attempts remaining.`,
      });
    }

    clearFailedAttempts(ip);
    const { token } = createAdminSession(db, user, req);
    setSessionCookie(res, token);

    recordAuditLog(db, {
      actor: user,
      action: 'LOGIN_SUCCESS',
      ipAddress: ip,
    });

    res.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  });

  app.post('/api/admin/logout', (req, res) => {
    const actor = getAuthenticatedAdmin(db, req);
    if (actor) {
      revokeSession(db, actor.jti);
      recordAuditLog(db, {
        actor,
        action: 'LOGOUT',
        ipAddress: req.ip || '',
      });
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // ── Protected Admin Routes (RBAC Enforced) ───────────────────────────────────

  app.post(
    '/api/admin/sessions/revoke-others',
    requireAdmin(db, ['owner', 'manager', 'staff']),
    (req, res) => {
      const revokedCount = revokeOtherSessions(
        db,
        req.adminUser.id,
        req.adminUser.jti
      );
      recordAuditLog(db, {
        actor: req.adminUser,
        action: 'SESSION_REVOKE_OTHERS',
        details: { revokedCount },
        ipAddress: req.ip || '',
      });
      res.json({ ok: true, revokedCount });
    }
  );

  app.post(
    '/api/admin/upload',
    requireAdmin(db, ['owner', 'manager']),
    (req, res) => {
      upload.single('image')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Upload failed' });
        }
        if (!req.file) {
          return res.status(400).json({ error: 'No image file provided' });
        }
        recordAuditLog(db, {
          actor: req.adminUser,
          action: 'IMAGE_UPLOAD',
          target: req.file.filename,
          ipAddress: req.ip || '',
        });
        res.status(201).json({
          imageUrl: `/uploads/${req.file.filename}`,
          filename: req.file.filename,
        });
      });
    }
  );

  app.get(
    '/api/admin/products',
    requireAdmin(db, ['owner', 'manager', 'staff']),
    (_req, res) => {
      const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
      res.json(rows.map(formatProduct));
    }
  );

  app.post(
    '/api/admin/products',
    requireAdmin(db, ['owner', 'manager']),
    (req, res) => {
      const {
        name,
        category,
        description = '',
        ingredients = '',
        spice_level = 'Medium',
        image_url = '',
        variants = [],
        is_featured = false,
        in_stock = true,
      } = req.body || {};

      if (!name?.trim() || !category?.trim()) {
        return res
          .status(400)
          .json({ error: 'Product name and category are required.' });
      }

      const cleanVariants = sanitizeVariants(variants);
      if (cleanVariants.length === 0) {
        return res
          .status(400)
          .json({ error: 'At least one weight & price variant is required.' });
      }

      let slug = slugify(name);
      const existing = db.prepare('SELECT id FROM products WHERE slug = ?').get(slug);
      if (existing) {
        slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
      }

      const result = db
        .prepare(
          `INSERT INTO products (
            name, slug, category, description, ingredients, spice_level,
            image_url, variants_json, is_featured, in_stock
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          name.trim(),
          slug,
          category.trim(),
          String(description).trim(),
          String(ingredients).trim(),
          String(spice_level).trim() || 'Medium',
          String(image_url).trim(),
          JSON.stringify(cleanVariants),
          is_featured ? 1 : 0,
          in_stock ? 1 : 0
        );

      const created = formatProduct(
        db
          .prepare('SELECT * FROM products WHERE id = ?')
          .get(result.lastInsertRowid)
      );

      recordAuditLog(db, {
        actor: req.adminUser,
        action: 'PRODUCT_CREATE',
        target: `product:${created.id}`,
        details: { name: created.name, variants: created.variants },
        ipAddress: req.ip || '',
      });

      res.status(201).json(created);
    }
  );

  app.put(
    '/api/admin/products/:id',
    requireAdmin(db, ['owner', 'manager']),
    (req, res) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Product not found' });

      const {
        name = existing.name,
        category = existing.category,
        description = existing.description,
        ingredients = existing.ingredients,
        spice_level = existing.spice_level,
        image_url = existing.image_url,
        variants,
        is_featured,
        in_stock,
      } = req.body || {};

      const cleanVariants =
        variants !== undefined
          ? sanitizeVariants(variants)
          : JSON.parse(existing.variants_json);

      if (cleanVariants.length === 0) {
        return res
          .status(400)
          .json({ error: 'At least one weight & price variant is required.' });
      }

      db.prepare(
        `UPDATE products
         SET name = ?, category = ?, description = ?, ingredients = ?,
             spice_level = ?, image_url = ?, variants_json = ?,
             is_featured = ?, in_stock = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        String(name).trim(),
        String(category).trim(),
        String(description).trim(),
        String(ingredients).trim(),
        String(spice_level).trim(),
        String(image_url).trim(),
        JSON.stringify(cleanVariants),
        is_featured !== undefined ? (is_featured ? 1 : 0) : existing.is_featured,
        in_stock !== undefined ? (in_stock ? 1 : 0) : existing.in_stock,
        id
      );

      const updated = formatProduct(
        db.prepare('SELECT * FROM products WHERE id = ?').get(id)
      );

      recordAuditLog(db, {
        actor: req.adminUser,
        action: 'PRODUCT_UPDATE',
        target: `product:${id}`,
        details: { name: updated.name, variants: updated.variants },
        ipAddress: req.ip || '',
      });

      res.json(updated);
    }
  );

  app.delete(
    '/api/admin/products/:id',
    requireAdmin(db, ['owner', 'manager']),
    (req, res) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT name FROM products WHERE id = ?').get(id);
      const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
      if (result.changes === 0) {
        return res.status(404).json({ error: 'Product not found' });
      }
      recordAuditLog(db, {
        actor: req.adminUser,
        action: 'PRODUCT_DELETE',
        target: `product:${id}`,
        details: { name: existing?.name },
        ipAddress: req.ip || '',
      });
      res.json({ deleted: true });
    }
  );

  app.get(
    '/api/admin/orders',
    requireAdmin(db, ['owner', 'manager', 'staff']),
    (_req, res) => {
      const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
      res.json(rows.map(formatOrder));
    }
  );

  app.patch(
    '/api/admin/orders/:id',
    requireAdmin(db, ['owner', 'manager', 'staff']),
    (req, res) => {
      const id = Number(req.params.id);
      const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
      if (!existing) return res.status(404).json({ error: 'Order not found' });

      const { order_status, payment_status } = req.body || {};
      const validStatuses = [
        'placed',
        'confirmed',
        'packed',
        'shipped',
        'delivered',
        'cancelled',
      ];
      const validPayStatuses = ['pending', 'paid', 'failed'];

      const nextOrderStatus = validStatuses.includes(order_status)
        ? order_status
        : existing.order_status;
      const nextPayStatus =
        req.adminUser.role === 'staff'
          ? existing.payment_status
          : validPayStatuses.includes(payment_status)
            ? payment_status
            : existing.payment_status;

      db.prepare(
        'UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?'
      ).run(nextOrderStatus, nextPayStatus, id);

      const updated = formatOrder(
        db.prepare('SELECT * FROM orders WHERE id = ?').get(id)
      );

      recordAuditLog(db, {
        actor: req.adminUser,
        action: 'ORDER_STATUS_UPDATE',
        target: `order:${updated.order_number}`,
        details: { order_status: nextOrderStatus, payment_status: nextPayStatus },
        ipAddress: req.ip || '',
      });

      res.json(updated);
    }
  );

  app.get(
    '/api/admin/notifications',
    requireAdmin(db, ['owner', 'manager']),
    (_req, res) => {
      const rows = db
        .prepare('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 100')
        .all();
      res.json(rows);
    }
  );

  // Team Management & Audit Logs (Owner only)
  app.get('/api/admin/users', requireAdmin(db, ['owner']), (_req, res) => {
    const users = db
      .prepare(
        'SELECT id, email, name, role, is_active, last_login_at, created_at FROM admin_users ORDER BY id ASC'
      )
      .all();
    res.json(users.map((u) => ({ ...u, is_active: Boolean(u.is_active) })));
  });

  app.post('/api/admin/users', requireAdmin(db, ['owner']), (req, res) => {
    const { email, name, role = 'staff', password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();

    if (!cleanEmail || !cleanName || !password || String(password).length < 8) {
      return res.status(400).json({
        error: 'Name, valid email, and password (min 8 chars) are required.',
      });
    }
    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }

    const exists = db
      .prepare('SELECT id FROM admin_users WHERE email = ?')
      .get(cleanEmail);
    if (exists) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const resInsert = db
      .prepare(
        `INSERT INTO admin_users (email, name, role, password_hash, is_active)
         VALUES (?, ?, ?, ?, 1)`
      )
      .run(cleanEmail, cleanName, role, hashPassword(password));

    const created = db
      .prepare(
        'SELECT id, email, name, role, is_active, last_login_at, created_at FROM admin_users WHERE id = ?'
      )
      .get(resInsert.lastInsertRowid);

    recordAuditLog(db, {
      actor: req.adminUser,
      action: 'STAFF_CREATE',
      target: `user:${cleanEmail}`,
      details: { role },
      ipAddress: req.ip || '',
    });

    res.status(201).json({ ...created, is_active: Boolean(created.is_active) });
  });

  app.patch('/api/admin/users/:id', requireAdmin(db, ['owner']), (req, res) => {
    const targetId = Number(req.params.id);
    if (targetId === req.adminUser.id && req.body?.is_active === false) {
      return res
        .status(400)
        .json({ error: 'You cannot deactivate your own active owner account.' });
    }

    const existing = db
      .prepare('SELECT * FROM admin_users WHERE id = ?')
      .get(targetId);
    if (!existing) return res.status(404).json({ error: 'User not found.' });

    const nextRole = VALID_ROLES.includes(req.body?.role)
      ? req.body.role
      : existing.role;
    const nextActive =
      req.body?.is_active !== undefined
        ? req.body.is_active
          ? 1
          : 0
        : existing.is_active;

    db.prepare('UPDATE admin_users SET role = ?, is_active = ? WHERE id = ?').run(
      nextRole,
      nextActive,
      targetId
    );

    if (!nextActive) {
      db.prepare('UPDATE admin_sessions SET revoked = 1 WHERE user_id = ?').run(
        targetId
      );
    }

    recordAuditLog(db, {
      actor: req.adminUser,
      action: 'STAFF_UPDATE',
      target: `user:${existing.email}`,
      details: { role: nextRole, is_active: Boolean(nextActive) },
      ipAddress: req.ip || '',
    });

    res.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', requireAdmin(db, ['owner']), (_req, res) => {
    const logs = db
      .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
      .all();
    res.json(logs);
  });

  app.get('/api/admin/settings', requireAdmin(db, ['owner']), (_req, res) => {
    const s = getSettingsMap(db);
    res.json({
      store_name: s.store_name || "Amma's Pantry",
      tagline: s.tagline || '',
      owner_phone: s.owner_phone || '',
      owner_email: s.owner_email || '',
      free_shipping_above: Number(s.free_shipping_above || 799),
      shipping_fee: Number(s.shipping_fee || 60),
      integrations: {
        razorpayConfigured: isRazorpayConfigured(),
        webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
        smsConfigured: Boolean(
          process.env.TWILIO_ACCOUNT_SID &&
            process.env.TWILIO_AUTH_TOKEN &&
            process.env.TWILIO_FROM_NUMBER
        ),
        emailConfigured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
      },
    });
  });

  app.put('/api/admin/settings', requireAdmin(db, ['owner']), (req, res) => {
    const {
      store_name,
      tagline,
      owner_phone,
      owner_email,
      free_shipping_above,
      shipping_fee,
      current_password,
      new_password,
    } = req.body || {};

    const upsert = db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );

    if (store_name !== undefined) upsert.run('store_name', String(store_name).trim());
    if (tagline !== undefined) upsert.run('tagline', String(tagline).trim());
    if (owner_phone !== undefined) upsert.run('owner_phone', String(owner_phone).trim());
    if (owner_email !== undefined) upsert.run('owner_email', String(owner_email).trim());
    if (free_shipping_above !== undefined) {
      upsert.run(
        'free_shipping_above',
        String(Math.max(0, Number(free_shipping_above) || 0))
      );
    }
    if (shipping_fee !== undefined) {
      upsert.run('shipping_fee', String(Math.max(0, Number(shipping_fee) || 0)));
    }

    if (new_password) {
      const userRow = db
        .prepare('SELECT * FROM admin_users WHERE id = ?')
        .get(req.adminUser.id);
      if (!verifyPassword(current_password, userRow?.password_hash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      if (String(new_password).length < 8) {
        return res
          .status(400)
          .json({ error: 'New password must be at least 8 characters.' });
      }
      db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(
        hashPassword(new_password),
        req.adminUser.id
      );
    }

    recordAuditLog(db, {
      actor: req.adminUser,
      action: 'SETTINGS_UPDATE',
      details: { passwordChanged: Boolean(new_password) },
      ipAddress: req.ip || '',
    });

    res.json({ ok: true });
  });

  return app;
}

function sanitizeVariants(variants) {
  if (!Array.isArray(variants)) return [];
  return variants
    .map((v) => ({
      weight: String(v?.weight || '').trim(),
      price: Math.round(Number(v?.price) || 0),
    }))
    .filter((v) => v.weight.length > 0 && v.price > 0);
}
