import crypto from "crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { hmacSha256 } from "@/lib/security";

/**
 * Reads an env var from process.env OR Cloudflare Workers runtime context.
 */
export function getEnv(name) {
  if (process.env[name] && String(process.env[name]).trim().length > 0) {
    return String(process.env[name]).trim();
  }
  try {
    const ctx = getCloudflareContext();
    const val = ctx?.env?.[name];
    if (val && String(val).trim().length > 0) {
      return String(val).trim();
    }
  } catch {
    // Not running inside Cloudflare Workers runtime
  }
  return "";
}

export function getRazorpayKeyId() {
  return getEnv("RAZORPAY_KEY_ID") || getEnv("NEXT_PUBLIC_RAZORPAY_KEY_ID");
}

export function getRazorpayKeySecret() {
  return getEnv("RAZORPAY_KEY_SECRET");
}

export function isRazorpayConfigured() {
  return Boolean(getRazorpayKeyId() && getRazorpayKeySecret());
}

export function isSimulatorEnabled() {
  if (getEnv("ENABLE_PAYMENT_SIMULATOR") === "false") return false;
  return true;
}

function getRazorpayAuthHeader() {
  const token = btoa(`${getRazorpayKeyId()}:${getRazorpayKeySecret()}`);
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
    getEnv("RAZORPAY_WEBHOOK_SECRET") ||
    getEnv("AUTH_SECRET") ||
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
