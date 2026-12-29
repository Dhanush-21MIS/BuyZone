import test from "node:test";
import assert from "node:assert/strict";

import {
  TAX_RATE,
  FREE_SHIPPING_THRESHOLD_PAISE,
  FLAT_SHIPPING_PAISE,
  formatINR,
  calculateOrderTotals,
} from "../src/lib/money.js";

import {
  generateRequestId,
  generateOrderNumber,
  timingSafeEqualHex,
  hmacSha256,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
  sanitizeMetadata,
  checkRateLimit,
} from "../src/lib/security.js";

import {
  createSessionToken,
  verifySessionToken,
} from "../src/lib/auth.js";

import {
  createSimulatorOrder,
  createSimulatorSignature,
  getSimulatorSecret,
} from "../src/lib/razorpay.js";

test("money: calculates GST 18% and FREE shipping at or above Rs 299", () => {
  const result = calculateOrderTotals([{ pricePaise: 30000, quantity: 1 }]);
  assert.equal(result.subtotalPaise, 30000);
  assert.equal(result.taxPaise, Math.round(30000 * TAX_RATE));
  assert.equal(result.shippingPaise, 0);
  assert.equal(result.totalPaise, 35400);
  assert.ok(result.subtotalPaise >= FREE_SHIPPING_THRESHOLD_PAISE);
});

test("money: applies flat Rs 49 shipping below Rs 299", () => {
  const result = calculateOrderTotals([{ pricePaise: 14900, quantity: 1 }]);
  assert.equal(result.subtotalPaise, 14900);
  assert.equal(result.taxPaise, Math.round(14900 * TAX_RATE));
  assert.equal(result.shippingPaise, FLAT_SHIPPING_PAISE);
  assert.equal(result.totalPaise, 14900 + result.taxPaise + 4900);
});

test("money: empty cart totals are all zero", () => {
  const result = calculateOrderTotals([]);
  assert.deepEqual(result, {
    subtotalPaise: 0,
    taxPaise: 0,
    shippingPaise: 0,
    totalPaise: 0,
  });
});

test("money: formatINR formats rupees correctly", () => {
  assert.equal(formatINR(48900), "₹489");
  assert.equal(formatINR(14950), "₹149.50");
});

test("security: requestId and orderNumber format checks", () => {
  assert.match(generateRequestId(), /^req_[a-z0-9]+_[a-f0-9]+$/);
  assert.match(generateOrderNumber(), /^MK-\d{6}-[A-F0-9]{6}$/);
});

test("security: HMAC-SHA256 payment signature accepts valid and rejects tampered", () => {
  const secret = "test_secret_12345";
  const orderId = "order_test_001";
  const paymentId = "pay_test_001";
  const validSig = hmacSha256(`${orderId}|${paymentId}`, secret);

  assert.equal(
    verifyRazorpayPaymentSignature(orderId, paymentId, validSig, secret),
    true
  );
  assert.equal(
    verifyRazorpayPaymentSignature(orderId, "pay_tampered", validSig, secret),
    false
  );
  assert.equal(
    verifyRazorpayPaymentSignature(orderId, paymentId, validSig, "wrong_secret"),
    false
  );
  assert.equal(timingSafeEqualHex("abc", "ab"), false);
});

test("security: webhook signature verification rejects tampered body", () => {
  const secret = "whsec_test_999";
  const rawBody = JSON.stringify({ event: "payment.captured", id: "evt_1" });
  const sig = hmacSha256(rawBody, secret);

  assert.equal(verifyRazorpayWebhookSignature(rawBody, sig, secret), true);
  assert.equal(
    verifyRazorpayWebhookSignature(rawBody.replace("evt_1", "evt_2"), sig, secret),
    false
  );
});

test("security: sanitizeMetadata redacts sensitive PII & secrets recursively", () => {
  const input = {
    orderId: "MK-123",
    password: "SuperSecretPassword",
    upiPin: "1234",
    nested: {
      cvv: "999",
      cardNumber: "4111111111111111",
      keySecret: "rzp_secret",
      safeField: "ok",
    },
  };
  const safe = sanitizeMetadata(input);
  assert.equal(safe.orderId, "MK-123");
  assert.equal(safe.password, "[REDACTED]");
  assert.equal(safe.upiPin, "[REDACTED]");
  assert.equal(safe.nested.cvv, "[REDACTED]");
  assert.equal(safe.nested.cardNumber, "[REDACTED]");
  assert.equal(safe.nested.keySecret, "[REDACTED]");
  assert.equal(safe.nested.safeField, "ok");
});

test("security: rate limiter blocks after maxRequests", () => {
  const key = `test_rl_${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
});

test("auth: session token verifies valid payload and rejects tampering", () => {
  const token = createSessionToken({
    userId: "user_1",
    email: "demo@mykart.dev",
    name: "Demo Shopper",
    role: "CUSTOMER",
  });

  const decoded = verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.userId, "user_1");
  assert.equal(decoded.email, "demo@mykart.dev");
  assert.equal(decoded.role, "CUSTOMER");

  // Tampered signature rejected
  assert.equal(verifySessionToken(`${token}x`), null);
  assert.equal(verifySessionToken("invalid.token"), null);
});

test("razorpay simulator: creates valid order and verifiable signature", () => {
  const order = createSimulatorOrder(48900, "BZ-TEST-1");
  assert.match(order.id, /^order_sim_[a-f0-9]+$/);
  assert.equal(order.amount, 48900);
  assert.equal(order.currency, "INR");

  const sig = createSimulatorSignature(order.id, "pay_sim_123");
  assert.equal(
    verifyRazorpayPaymentSignature(
      order.id,
      "pay_sim_123",
      sig,
      getSimulatorSecret()
    ),
    true
  );
});
