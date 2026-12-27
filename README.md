# MyKart — Secure E-Commerce Web App & PWA

A full-stack e-commerce web application & installable PWA built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **PostgreSQL + Prisma**, **Razorpay** (plus an interactive Test Failure Simulator), and a **Dual Audit & Log File Management System**.

## Key Features
- **Storefront & Installable PWA** (`public/manifest.json`, `public/sw.js`) with 12 seeded sample products, category filtering, search, and server-synced cart.
- **High-Security Checkout:**
  - Server-side price, GST (18%), and shipping recalculation (zero client trust).
  - Idempotency keys prevent duplicate orders on double-clicks or retries.
  - HMAC-SHA256 signature verification for Razorpay payments and webhooks.
  - HttpOnly signed session cookies, bcrypt password hashing, security headers, and rate limiting.
- **Solving "Amount Deducted, Payment Unsuccessful":**
  - Signed webhook recovery endpoint (`/api/payments/webhook`).
  - Live status check endpoint (`/api/payments/check-status`) with **"Money Deducted? Verify Status Now"** button on Orders & Checkout screens.
  - Admin Reconciliation panel (`/admin`) with one-click **Recover to PAID** and **Issue Refund**.
- **Dual Logging & Crash Management (No Datadog required):**
  - Rotating daily JSONL log files in `/logs/` (`payments-*.log`, `reconciliation-*.log`, `crashes-*.log`, `errors-*.log`, `system-*.log`).
  - PostgreSQL `SystemLog` table with correlation `requestId`, filtering, stack traces, and automatic PII/secret masking.
  - Frontend Crash Catchers (`ErrorBoundary`, `window.onerror`, `unhandledrejection`) reporting to `/api/logs/client`.
  - Built-in **Admin Log File Manager** to inspect and download `.log` files directly.

## Quick Start

### 1. Start PostgreSQL
```bash
docker compose up -d
```
*(Or point `DATABASE_URL` in `.env` to your own local/cloud PostgreSQL database.)*

### 2. Push Schema & Seed Sample Data
```bash
npm run db:setup
```

### 3. Run the App
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Seeded Test Accounts
| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `demo@mykart.dev` | `Demo@1234` |
| **Admin (Logs & Refunds)** | `admin@mykart.dev` | `Admin@1234` |

## Switching to Real Razorpay Test Mode
By default, leaving `RAZORPAY_KEY_ID` blank enables the built-in **Razorpay Test Simulator** so you can test:
- Pay & Confirm Success
- **Amount Deducted, Payment Unsuccessful**
- Bank Declined
- Network Drop Mid-Payment
- User Cancelled

To use real Razorpay Test Mode, update `.env`:
```env
RAZORPAY_KEY_ID="rzp_test_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."
NEXT_PUBLIC_RAZORPAY_KEY_ID="rzp_test_..."
```
