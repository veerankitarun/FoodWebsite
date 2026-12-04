# Changelog

All notable changes to this project will be documented in this file.

## [2.0.0] - 2026-12-04

### Added
- **Split Storefront & Admin Architecture**:
  - **Customer Storefront (`apps/storefront`)**: Standalone React + Vite + Tailwind CSS application (`vite.config.storefront.js`, builds to `dist/storefront`) featuring product catalog, product detail modal, cart drawer, checkout modal, interactive test payment gateway modal, and order confirmation view with zero admin bundle code.
  - **Isolated Admin Portal (`apps/admin`)**: Separate React + Vite + Tailwind CSS application (`vite.config.admin.js`, builds to `dist/admin`) for catalog management, image uploads, order management, staff/RBAC administration, notification logs, and audit history.
  - **Shared Package (`packages/shared`)**: Common `apiRequest` helper, `formatINR` currency formatter, fallback SVG artwork, and shared Tailwind styles.
- **Hardened Express + SQLite Backend (`server/`)**:
  - **Database Schema (`server/db.js`)**: `node:sqlite` tables for `products`, `orders`, `settings`, `notification_logs`, `admin_users`, `admin_sessions`, and `audit_logs` with default seed data.
  - **Authentication & RBAC (`server/auth.js`)**: `owner`, `manager`, and `staff` roles; `scrypt` password hashing; HMAC-SHA256 signed `HttpOnly` session cookies backed by revocable `admin_sessions` (including "Sign Out Other Devices"); and IP-based login rate limiting (lockout after 5 failed attempts).
  - **Security & CORS (`server/app.js`)**: Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), `noindex, nofollow` and `Cache-Control: no-store` on `/api/admin`, explicit CORS origin allowlist for split storefront/admin origins, image upload validation with `multer`, and comprehensive `audit_logs`.
- **Payments & Idempotent Notifications**:
  - **Razorpay + Test Gateway (`server/payments.js`)**: Server-side order creation, payment signature verification, raw-body webhook handler (`/api/webhooks/razorpay`), and a built-in Interactive Test Gateway fallback when Razorpay keys are not set.
  - **SMS & Email Alerts (`server/notifications.js`)**: Twilio SMS and Nodemailer SMTP email notifications with atomic `notifications_dispatched` idempotency to prevent duplicate alerts across browser verification and webhooks, plus local simulation logging when credentials are omitted.
- **Configuration, Documentation & Tests**:
  - Added `package.json`, `package-lock.json`, `.env.example`, and `.gitignore` (excluding `node_modules/`, `dist/`, `.env`, `data/`, `uploads/`, and `*.log`).
  - Added automated API integration tests in `server/tests/api.test.js` covering catalog, RBAC auth, image uploads, product CRUD, checkout, webhooks, idempotent alerts, and login rate limiting.

### Changed
- Updated `README.md` with split architecture details, local development instructions, production build/origin configuration, and payment/notification environment variable documentation.
