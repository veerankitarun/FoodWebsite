import twilio from 'twilio';
import nodemailer from 'nodemailer';
import { getSettingsMap } from './db.js';

function formatOrderItemsText(items) {
  return items
    .map((item) => `• ${item.name} (${item.weight}) x${item.quantity} = ₹${item.line_total}`)
    .join('\n');
}

function formatOrderItemsHtml(items) {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #f0e4d4;">${escapeHtml(item.name)} (${escapeHtml(item.weight)})</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0e4d4;text-align:center;">${item.quantity}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #f0e4d4;text-align:right;">₹${item.line_total}</td>
      </tr>`
    )
    .join('');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendOrderNotifications(db, order) {
  // Atomic idempotency check: prevent duplicate alerts if browser verify + webhook both fire
  const claim = db
    .prepare(
      'UPDATE orders SET notifications_dispatched = 1 WHERE id = ? AND notifications_dispatched = 0'
    )
    .run(order.id);

  if (claim.changes === 0) {
    return [];
  }

  const settings = getSettingsMap(db);
  const storeName = settings.store_name || "Amma's Pantry";
  const ownerPhone = settings.owner_phone || process.env.OWNER_PHONE || '';
  const ownerEmail = settings.owner_email || process.env.OWNER_EMAIL || '';

  const itemsText = formatOrderItemsText(order.items);
  const smsBody = [
    `[${storeName}] New Order #${order.order_number}!`,
    `Amount: ₹${order.total_amount} (${order.payment_status.toUpperCase()})`,
    `Customer: ${order.customer_name} (${order.customer_phone})`,
    `City: ${order.city} - ${order.pincode}`,
    `Items:`,
    itemsText,
  ].join('\n');

  const emailSubject = `[${storeName}] New Order #${order.order_number} - ₹${order.total_amount}`;
  const emailHtml = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#2A1C12;background:#FFFBF5;padding:24px;border:1px solid #EADBC8;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#9A3412;">New Order Received — #${escapeHtml(order.order_number)}</h2>
      <p style="margin:0 0 16px;color:#6B4F3A;">Payment: <strong>${escapeHtml(order.payment_method.toUpperCase())}</strong> (${escapeHtml(order.payment_status.toUpperCase())})</p>
      <div style="background:#FFFFFF;padding:16px;border-radius:8px;border:1px solid #EADBC8;margin-bottom:16px;">
        <p style="margin:4px 0;"><strong>Customer:</strong> ${escapeHtml(order.customer_name)}</p>
        <p style="margin:4px 0;"><strong>Phone:</strong> ${escapeHtml(order.customer_phone)}</p>
        <p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(order.customer_email)}</p>
        <p style="margin:4px 0;"><strong>Delivery Address:</strong> ${escapeHtml(order.shipping_address)}, ${escapeHtml(order.city)} - ${escapeHtml(order.pincode)}</p>
        ${order.notes ? `<p style="margin:4px 0;"><strong>Notes:</strong> ${escapeHtml(order.notes)}</p>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;background:#FFFFFF;border-radius:8px;overflow:hidden;border:1px solid #EADBC8;">
        <thead>
          <tr style="background:#F7EDE0;">
            <th style="padding:10px 12px;text-align:left;">Item</th>
            <th style="padding:10px 12px;text-align:center;">Qty</th>
            <th style="padding:10px 12px;text-align:right;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${formatOrderItemsHtml(order.items)}
        </tbody>
      </table>
      <div style="margin-top:16px;text-align:right;font-size:16px;">
        <div>Subtotal: ₹${order.subtotal} | Shipping: ₹${order.shipping_fee}</div>
        <div style="font-size:20px;font-weight:bold;color:#9A3412;margin-top:4px;">Total: ₹${order.total_amount}</div>
      </div>
    </div>
  `;

  const results = [];

  if (ownerPhone) {
    results.push(await dispatchSms(db, order, ownerPhone, smsBody));
  }

  if (ownerEmail) {
    results.push(
      await dispatchEmail(db, order, ownerEmail, emailSubject, smsBody, emailHtml)
    );
  }

  if (order.customer_email && order.customer_email.toLowerCase() !== ownerEmail.toLowerCase()) {
    const customerSubject = `Order Confirmed #${order.order_number} — ${storeName}`;
    const customerHtml = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#2A1C12;background:#FFFBF5;padding:24px;border:1px solid #EADBC8;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#9A3412;">Thank you for your order, ${escapeHtml(order.customer_name)}!</h2>
        <p style="margin:0 0 16px;color:#6B4F3A;">Your homemade treats from <strong>${escapeHtml(storeName)}</strong> are confirmed. Order <strong>#${escapeHtml(order.order_number)}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;background:#FFFFFF;border-radius:8px;overflow:hidden;border:1px solid #EADBC8;">
          <thead>
            <tr style="background:#F7EDE0;">
              <th style="padding:10px 12px;text-align:left;">Item</th>
              <th style="padding:10px 12px;text-align:center;">Qty</th>
              <th style="padding:10px 12px;text-align:right;">Price</th>
            </tr>
          </thead>
          <tbody>
            ${formatOrderItemsHtml(order.items)}
          </tbody>
        </table>
        <p style="margin-top:16px;font-size:18px;font-weight:bold;color:#9A3412;text-align:right;">Total: ₹${order.total_amount}</p>
        <p style="color:#6B4F3A;font-size:13px;">Delivering to: ${escapeHtml(order.shipping_address)}, ${escapeHtml(order.city)} - ${escapeHtml(order.pincode)}</p>
      </div>
    `;
    results.push(
      await dispatchEmail(
        db,
        order,
        order.customer_email,
        customerSubject,
        `Thank you for ordering from ${storeName}! Order #${order.order_number}, Total: ₹${order.total_amount}`,
        customerHtml
      )
    );
  }

  return results;
}

async function dispatchSms(db, order, recipient, message) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  let status = 'simulated';
  let providerResponse = 'Twilio credentials not configured — logged locally in test fallback mode.';

  if (sid && token && from) {
    try {
      const client = twilio(sid, token);
      const res = await client.messages.create({
        body: message,
        from,
        to: recipient,
      });
      status = 'sent';
      providerResponse = `Twilio SID: ${res.sid}`;
    } catch (err) {
      status = 'failed';
      providerResponse = err?.message || 'Twilio send failed';
    }
  } else {
    console.log(`\n[SMS ${status.toUpperCase()}] To: ${recipient}\n${message}\n`);
  }

  db.prepare(`
    INSERT INTO notification_logs (order_id, order_number, channel, recipient, subject, message, status, provider_response)
    VALUES (?, ?, 'sms', ?, 'Order SMS Alert', ?, ?, ?)
  `).run(order.id, order.order_number, recipient, message, status, providerResponse);

  return { channel: 'sms', recipient, status, providerResponse };
}

async function dispatchEmail(db, order, recipient, subject, textBody, htmlBody) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true';
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const fromName = process.env.SMTP_FROM_NAME || "Amma's Pantry";

  let status = 'simulated';
  let providerResponse = 'SMTP credentials not configured — logged locally in test fallback mode.';

  if (user && pass) {
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      });
      const info = await transporter.sendMail({
        from: `"${fromName}" <${user}>`,
        to: recipient,
        subject,
        text: textBody,
        html: htmlBody,
      });
      status = 'sent';
      providerResponse = `MessageId: ${info.messageId}`;
    } catch (err) {
      status = 'failed';
      providerResponse = err?.message || 'SMTP send failed';
    }
  } else {
    console.log(`\n[EMAIL ${status.toUpperCase()}] To: ${recipient} | Subject: ${subject}\n${textBody}\n`);
  }

  db.prepare(`
    INSERT INTO notification_logs (order_id, order_number, channel, recipient, subject, message, status, provider_response)
    VALUES (?, ?, 'email', ?, ?, ?, ?, ?)
  `).run(order.id, order.order_number, recipient, subject, textBody, status, providerResponse);

  return { channel: 'email', recipient, status, providerResponse };
}
