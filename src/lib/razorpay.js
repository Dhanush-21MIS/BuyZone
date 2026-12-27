import crypto from "crypto";
import { hmacSha256 } from "@/lib/security";

export function isRazorpayConfigured() {
  return Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_KEY_ID.trim().length > 0 &&
      process.env.RAZORPAY_KEY_SECRET.trim().length > 0
  );
}

export function isSimulatorEnabled() {
  if (process.env.ENABLE_PAYMENT_SIMULATOR === "false") return false;
  return true;
}

function getRazorpayAuthHeader() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const token = btoa(`${keyId}:${keySecret}`);
  return `Basic ${token}`;
}

/**
 * Workers-native Razorpay REST API call (uses global fetch, no Node http SDK).
 */
export async function createRazorpayOrder({ amountPaise, receipt, notes = {} }) {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: getRazorpayAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt,
      notes,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const desc =
      data?.error?.description ||
      data?.error?.code ||
      `Razorpay API HTTP ${res.status}`;
    throw new Error(`Razorpay order error: ${desc}`);
  }
  return data;
}

export async function fetchRazorpayOrderPayments(gatewayOrderId) {
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(gatewayOrderId)}/payments`,
    {
      headers: {
        Authorization: getRazorpayAuthHeader(),
      },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error?.description || `Razorpay fetchPayments HTTP ${res.status}`
    );
  }
  return data;
}

export async function refundRazorpayPayment(gatewayPaymentId, amountPaise, notes = {}) {
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}/refund`,
    {
      method: "POST",
      headers: {
        Authorization: getRazorpayAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: amountPaise, notes }),
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data?.error?.description || `Razorpay refund HTTP ${res.status}`
    );
  }
  return data;
}

export function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null;
  return {
    orders: {
      create: ({ amount, receipt, notes }) =>
        createRazorpayOrder({ amountPaise: amount, receipt, notes }),
      fetchPayments: (orderId) => fetchRazorpayOrderPayments(orderId),
    },
    payments: {
      refund: (paymentId, { amount, notes }) =>
        refundRazorpayPayment(paymentId, amount, notes),
    },
  };
}

export function getSimulatorSecret() {
  return (
    process.env.RAZORPAY_WEBHOOK_SECRET ||
    process.env.AUTH_SECRET ||
    "mykart-simulator-secret"
  );
}

export function createSimulatorOrder(amountPaise, receipt) {
  const id = `order_sim_${crypto.randomBytes(6).toString("hex")}`;
  return {
    id,
    amount: amountPaise,
    currency: "INR",
    receipt,
    status: "created",
  };
}

export function createSimulatorSignature(orderId, paymentId) {
  return hmacSha256(`${orderId}|${paymentId}`, getSimulatorSecret());
}
