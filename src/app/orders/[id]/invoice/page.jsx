"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Printer, ArrowLeft, ShieldCheck } from "lucide-react";
import { formatINR } from "@/lib/money";

export default function InvoicePage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`/api/orders/${id}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Invoice unavailable");
        setOrder(data.order);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load invoice");
      }
    };
    if (id) void load();
  }, [id]);

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center">
        <div className="az-card p-8">
          <p className="text-sm text-[#cc0c39] font-medium">{error}</p>
          <Link href="/orders" className="mt-4 inline-block text-xs az-link">
            ← Back to Your Orders
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="az-card p-8 text-sm text-[#565959]">
          Loading GST Invoice...
        </div>
      </div>
    );
  }

  const payment = order.payments?.[0];

  return (
    <div className="max-w-[820px] mx-auto px-3 sm:px-6 py-6">
      <div className="print:hidden mb-4 flex items-center justify-between gap-2">
        <Link
          href="/orders"
          className="text-xs az-link inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Your Orders
        </Link>
        <button
          onClick={() => window.print()}
          className="px-5 py-2 az-btn-cart text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Print / Save PDF Invoice
        </button>
      </div>

      <div className="bg-white border border-[#d5d9d9] p-6 sm:p-10 shadow-sm print:border-0 print:shadow-none">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b-2 border-[#131921]">
          <div>
            <div className="flex items-baseline">
              <span className="text-2xl font-bold text-[#131921]">BuyZone</span>
              <span className="text-xs text-[#565959] ml-0.5">.in</span>
            </div>
            <p className="text-xs text-[#565959] mt-1">
              Tax Invoice / Bill of Supply
            </p>
            <p className="text-[11px] text-[#565959]">
              BuyZone Retail India Pvt. Ltd. • GSTIN: 29AABCB1234F1Z5
            </p>
          </div>
          <div className="text-right text-xs space-y-0.5">
            <div className="font-bold text-[#0f1111]">
              Invoice #: INV-{order.orderNumber}
            </div>
            <div className="text-[#565959]">
              Order #: <span className="font-mono">{order.orderNumber}</span>
            </div>
            <div className="text-[#565959]">
              Date: {new Date(order.createdAt).toLocaleDateString("en-IN")}
            </div>
            <div
              className={`font-bold ${
                order.status === "PAID" ? "text-[#007600]" : "text-[#c45500]"
              }`}
            >
              Status: {order.status}
            </div>
          </div>
        </div>

        {/* Addresses & Payment Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5 border-b border-[#e7e7e7] text-xs">
          <div>
            <h2 className="font-bold uppercase text-[#565959] mb-1">
              Shipping Address
            </h2>
            <p className="font-semibold text-[#0f1111]">{order.shippingName}</p>
            <p className="text-[#0f1111]">{order.shippingAddress}</p>
            <p className="text-[#0f1111]">
              {order.shippingCity} - {order.shippingPincode}
            </p>
            <p className="text-[#565959] mt-0.5">Phone: {order.shippingPhone}</p>
          </div>
          <div className="sm:text-right">
            <h2 className="font-bold uppercase text-[#565959] mb-1">
              Payment Details
            </h2>
            <p className="text-[#0f1111]">
              Gateway: <strong>{payment?.gateway || "RAZORPAY"}</strong>
            </p>
            <p className="text-[#0f1111]">
              Method: <strong>{payment?.method || "ONLINE"}</strong>
            </p>
            {payment?.gatewayPaymentId && (
              <p className="font-mono text-[#565959]">
                Payment ID: {payment.gatewayPaymentId}
              </p>
            )}
            {payment?.signatureVerified && (
              <p className="inline-flex items-center gap-1 text-[#007600] font-semibold mt-1">
                <ShieldCheck className="w-3.5 h-3.5" /> HMAC Signature Verified
              </p>
            )}
          </div>
        </div>

        {/* Items Table */}
        <table className="w-full text-xs mt-5 border-collapse">
          <thead>
            <tr className="bg-[#f0f2f2] border-y border-[#d5d9d9] text-left text-[#565959] uppercase">
              <th className="py-2.5 px-3">Item</th>
              <th className="py-2.5 px-3 text-center">Qty</th>
              <th className="py-2.5 px-3 text-right">Unit Price</th>
              <th className="py-2.5 px-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e7e7e7]">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-3 px-3 text-[#0f1111] font-medium">
                  {item.titleSnapshot}
                </td>
                <td className="py-3 px-3 text-center">{item.quantity}</td>
                <td className="py-3 px-3 text-right">
                  {formatINR(item.pricePaiseSnapshot)}
                </td>
                <td className="py-3 px-3 text-right font-semibold">
                  {formatINR(item.pricePaiseSnapshot * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-6 flex justify-end">
          <div className="w-full max-w-[280px] text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[#565959]">Taxable Subtotal:</span>
              <span>{formatINR(order.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#565959]">GST (18%):</span>
              <span>{formatINR(order.taxPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#565959]">Delivery Charges:</span>
              <span>
                {order.shippingPaise === 0
                  ? "FREE"
                  : formatINR(order.shippingPaise)}
              </span>
            </div>
            <div className="pt-2 border-t-2 border-[#131921] flex justify-between text-base font-bold text-[#0f1111]">
              <span>Grand Total:</span>
              <span>{formatINR(order.totalPaise)}</span>
            </div>
          </div>
        </div>

        <p className="mt-10 pt-4 border-t border-[#e7e7e7] text-[10px] text-[#565959] text-center">
          This is a computer-generated GST tax invoice from BuyZone.in and does
          not require a physical signature.
        </p>
      </div>
    </div>
  );
}
