# Amma's Pantry — Production-Ready Split Architecture

Full-stack food storefront and isolated Admin Portal built with **React + Vite + Tailwind CSS**, **Express**, and **Node SQLite (`node:sqlite`)**.

## Architecture (Separated Storefront & Admin)
- **Customer Storefront (`apps/storefront` → `dist/storefront`)**: Zero admin JavaScript or routes included in the public bundle.
- **Isolated Admin Portal (`apps/admin` → `dist/admin`)**: Separate Vite build with `noindex, nofollow` and `Cache-Control: no-store`. Served automatically on `admin.*` subdomains (e.g. `admin.ammapantry.in`), on port `5174` in dev, or at `/admin` in single-host local fallback.
- **Hardened Backend (`server/`)**:
  - **RBAC (`owner`, `manager`, `staff`)** via `admin_users`
  - **Revocable DB-backed sessions** (`admin_sessions`) with HMAC-SHA256 `HttpOnly` cookies & "Sign Out Other Devices"
  - **Security Audit Trail** (`audit_logs`) tracking logins, product edits, order updates, and staff changes
  - **Razorpay Webhooks (`/api/webhooks/razorpay`)** + **Idempotent SMS & Email alerts** so notifications never duplicate or get lost if a customer closes their browser after UPI payment.

## Running Locally

```bash
npm run dev
```

- **Storefront**: http://localhost:5173
- **Admin Portal**: http://localhost:5174 (default dev login: `owner@ammapantry.in` / `AmmaPantry@2026`)

## Production Build & Server

```bash
npm run build
npm start
```

- Point `ammapantry.in` and `admin.ammapantry.in` to the Express server (or deploy `dist/storefront` and `dist/admin` on separate CDN origins with `STOREFRONT_ORIGIN` and `ADMIN_ORIGIN` configured in `.env`).

## Configuring Live Payment, Webhooks, SMS & Email (`.env`)
- **Razorpay**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Owner Alerts**: `OWNER_PHONE`, `OWNER_EMAIL`
- **Twilio SMS**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- **Gmail / SMTP Email**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (use a Gmail App Password)
