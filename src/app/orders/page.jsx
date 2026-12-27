"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Package, RefreshCw, CheckCircle2, AlertTriangle, XCircle, } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export default function OrdersPage() {
    const { user } = useApp();
    const { showToast } = useToast();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [checkingId, setCheckingId] = useState(null);
    const [retryingId, setRetryingId] = useState(null);
    const [statusMessage, setStatusMessage] = useState({});
    const [retryModal, setRetryModal] = useState(null);
    const [verifying, setVerifying] = useState(false);
    const loadOrders = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/orders", { cache: "no-store" });
            if (!res.ok)
                return;
            const data = await res.json();
            setOrders(data.orders || []);
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        if (user)
            void loadOrders();
        else
            setLoading(false);
    }, [user]);
    const loadRazorpayScript = () => new Promise((resolve) => {
        if (typeof window !== "undefined" && window.Razorpay)
            return resolve(true);
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
    const checkPaymentStatus = async (orderId) => {
        setCheckingId(orderId);
        try {
            const res = await fetch("/api/payments/check-status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId }),
            });
            const data = await res.json();
            setStatusMessage((prev) => ({
                ...prev,
                [orderId]: data.message || "Status checked.",
            }));
            showToast("Status Checked", data.message || "Live status refreshed.", data.status === "CAPTURED" ? "success" : "info");
            await loadOrders();
        }
        finally {
            setCheckingId(null);
        }
    };
    const handleRetryPayment = async (order) => {
        setRetryingId(order.id);
        try {
            const res = await fetch(`/api/orders/${order.id}/retry`, {
                method: "POST",
            });
            const data = await res.json();
            if (!res.ok) {
                setStatusMessage((prev) => ({
                    ...prev,
                    [order.id]: data.error || "Cannot retry payment.",
                }));
                return;
            }
            if (data.gatewayMode === "RAZORPAY" && data.razorpayKeyId) {
                const loaded = await loadRazorpayScript();
                if (!loaded || !window.Razorpay) {
                    setStatusMessage((prev) => ({
                        ...prev,
                        [order.id]: "Could not load Razorpay Checkout SDK.",
                    }));
                    return;
                }
                const rzp = new window.Razorpay({
                    key: data.razorpayKeyId,
                    amount: data.order.totalPaise,
                    currency: "INR",
                    name: "BuyZone",
                    description: `Retry Order ${data.order.orderNumber}`,
                    order_id: data.payment.gatewayOrderId,
                    prefill: { name: user?.name || "", email: user?.email || "" },
                    theme: { color: "#131921" },
                    handler: async (response) => {
                        await fetch("/api/payments/verify", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                                orderId: data.order.id,
                                gatewayOrderId: response.razorpay_order_id,
                                gatewayPaymentId: response.razorpay_payment_id,
                                gatewaySignature: response.razorpay_signature,
                            }),
                        });
                        setStatusMessage((prev) => ({
                            ...prev,
                            [order.id]: "Retry payment verified!",
                        }));
                        await loadOrders();
                    },
                });
                rzp.open();
            }
            else {
                setRetryModal({
                    orderId: data.order.id,
                    orderNumber: data.order.orderNumber,
                    totalPaise: data.order.totalPaise,
                    gatewayOrderId: data.payment.gatewayOrderId,
                });
            }
        }
        finally {
            setRetryingId(null);
        }
    };
    const runRetryScenario = async (scenario) => {
        if (!retryModal)
            return;
        setVerifying(true);
        try {
            const res = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    orderId: retryModal.orderId,
                    gatewayOrderId: retryModal.gatewayOrderId,
                    method: "UPI",
                    simulatorScenario: scenario,
                }),
            });
            const data = await res.json();
            setStatusMessage((prev) => ({
                ...prev,
                [retryModal.orderId]: data.status === "CAPTURED"
                    ? "Retry payment succeeded and order is now PAID!"
                    : data.message || "Payment attempt updated.",
            }));
            showToast(data.status === "CAPTURED" ? "Payment Succeeded" : "Payment Update", data.status === "CAPTURED" ? "Order is now PAID." : data.message, data.status === "CAPTURED" ? "success" : "warning");
            setRetryModal(null);
            await loadOrders();
        }
        finally {
            setVerifying(false);
        }
    };
    if (!user && !loading) {
        return (<div className="max-w-[540px] mx-auto px-4 py-12 text-center">
        <div className="az-card p-10">
          <Package className="w-10 h-10 text-[#0f1111] mx-auto mb-3"/>
          <h1 className="text-lg font-medium text-[#0f1111]">
            Sign in to view your orders
          </h1>
          <Link href="/login" className="mt-4 inline-block px-8 py-2 text-sm font-medium az-btn-cart">
            Sign in
          </Link>
        </div>
      </div>);
    }
    return (<div className="max-w-[1000px] mx-auto px-2 sm:px-4 py-5">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-medium text-[#0f1111]">Your Orders</h1>
        <button onClick={loadOrders} className="text-xs az-link font-medium inline-flex items-center gap-1 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5"/> Refresh
        </button>
      </div>

      {loading ? (<div className="az-card p-8 text-sm text-[#565959]">
          Loading orders...
        </div>) : orders.length === 0 ? (<div className="az-card p-12 text-center">
          <Package className="w-10 h-10 text-[#888c8c] mx-auto mb-3"/>
          <p className="text-sm font-medium text-[#0f1111]">
            You have not placed any orders yet.
          </p>
          <Link href="/" className="mt-4 inline-block px-8 py-2 text-sm font-medium az-btn-cart">
            Shop on BuyZone
          </Link>
        </div>) : (<div className="space-y-4">
          {orders.map((order) => {
                const payment = order.payments[0];
                const isPaid = order.status === "PAID";
                const isRefunded = order.status === "REFUNDED";
                const hasDeducted = order.payments.some((p) => p.amountDeducted || p.status === "AMOUNT_DEDUCTED_UNCONFIRMED");
                const isStuck = payment?.status === "AMOUNT_DEDUCTED_UNCONFIRMED" ||
                    payment?.status === "PENDING";
                const canRetry = !isPaid && !isRefunded && !hasDeducted;
                return (<div key={order.id} className="bg-white border border-[#d5d9d9] rounded-[8px] overflow-hidden">
                {/* Classic Amazon Gray Order Header Bar */}
                <div className="bg-[#f0f2f2] border-b border-[#d5d9d9] px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs text-[#565959]">
                  <div className="flex flex-wrap gap-6">
                    <div>
                      <div className="uppercase text-[10px] font-semibold">
                        Order Placed
                      </div>
                      <div className="text-[#0f1111]">
                        {new Date(order.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div>
                      <div className="uppercase text-[10px] font-semibold">
                        Total
                      </div>
                      <div className="text-[#0f1111] font-medium">
                        {formatINR(order.totalPaise)}
                      </div>
                    </div>
                    {payment?.method && (<div>
                        <div className="uppercase text-[10px] font-semibold">
                          Method
                        </div>
                        <div className="text-[#0f1111]">{payment.method}</div>
                      </div>)}
                  </div>
                  <div className="text-right">
                    <div className="uppercase text-[10px] font-semibold">
                      Order # {order.orderNumber}
                    </div>
                    <div className="flex items-center justify-end gap-3 mt-0.5">
                      <span className={`font-bold ${isPaid
                        ? "text-[#007600]"
                        : isRefunded
                            ? "text-[#007185]"
                            : isStuck
                                ? "text-[#c45500]"
                                : "text-[#cc0c39]"}`}>
                        {payment?.status === "AMOUNT_DEDUCTED_UNCONFIRMED"
                        ? "AMOUNT DEDUCTED • PENDING"
                        : order.status}
                      </span>
                      {isPaid && (<Link href={`/orders/${order.id}/invoice`} className="az-link font-semibold">
                          Invoice
                        </Link>)}
                    </div>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4">
                  <div className="space-y-1.5 text-sm text-[#0f1111]">
                    {order.items.map((item) => (<div key={item.id} className="flex justify-between">
                        <span>
                          {item.titleSnapshot} × {item.quantity}
                        </span>
                        <span className="font-medium">
                          {formatINR(item.pricePaiseSnapshot * item.quantity)}
                        </span>
                      </div>))}
                  </div>

                  {payment?.refundId && (<p className="text-xs font-mono text-[#007185] mt-2">
                      Refund Reference: {payment.refundId}
                    </p>)}

                  {payment?.errorDescription && !isPaid && !isRefunded && (<div className="mt-3 text-xs text-[#c45500] bg-[#fcf5ee] border border-[#f5c28b] px-3 py-2 rounded-[4px]">
                      {payment.errorDescription}
                    </div>)}

                  {statusMessage[order.id] && (<div className="mt-3 text-xs text-[#007185] bg-[#f7fafa] border border-[#007185]/30 px-3 py-2 rounded-[4px]">
                      {statusMessage[order.id]}
                    </div>)}

                  {!isPaid && !isRefunded && (<div className="mt-4 flex flex-wrap gap-2">
                      {canRetry && (<button onClick={() => handleRetryPayment(order)} disabled={retryingId === order.id} className="px-4 py-1.5 text-xs font-medium az-btn-cart cursor-pointer">
                          {retryingId === order.id
                                ? "Opening..."
                                : "Retry Payment"}
                        </button>)}
                      <button onClick={() => checkPaymentStatus(order.id)} disabled={checkingId === order.id} className="px-4 py-1.5 text-xs font-medium az-btn-buy inline-flex items-center gap-1.5 cursor-pointer">
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingId === order.id ? "animate-spin" : ""}`}/>
                        Money Deducted? Verify Status Now
                      </button>
                    </div>)}
                </div>
              </div>);
            })}
        </div>)}

      {/* Retry Simulator Modal */}
      {retryModal && (<div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-[8px] max-w-sm w-full overflow-hidden shadow-2xl">
            <div className="bg-[#131921] p-4 text-white flex justify-between items-center">
              <div>
                <p className="text-[11px] uppercase text-[#febd69] font-bold">
                  Retry Payment
                </p>
                <p className="text-lg font-bold">
                  {formatINR(retryModal.totalPaise)}
                </p>
              </div>
              <span className="text-xs font-mono bg-white/15 px-2 py-0.5 rounded-[2px]">
                {retryModal.orderNumber}
              </span>
            </div>
            <div className="p-4 space-y-2">
              <button disabled={verifying} onClick={() => runRetryScenario("SUCCESS")} className="w-full py-2.5 px-3 az-btn-cart text-sm font-semibold flex items-center justify-between cursor-pointer">
                <span>Pay &amp; Confirm Success</span>
                <CheckCircle2 className="w-4 h-4 text-[#007600]"/>
              </button>
              <button disabled={verifying} onClick={() => runRetryScenario("AMOUNT_DEDUCTED_CALLBACK_FAILED")} className="w-full py-2.5 px-3 az-btn-buy text-sm font-semibold flex items-center justify-between cursor-pointer">
                <span>Amount Deducted, Unconfirmed</span>
                <AlertTriangle className="w-4 h-4"/>
              </button>
              <button disabled={verifying} onClick={() => runRetryScenario("BANK_DECLINED")} className="w-full py-2.5 px-3 rounded-full bg-rose-50 text-[#cc0c39] border border-[#cc0c39] text-sm font-semibold flex items-center justify-between cursor-pointer">
                <span>Simulate Bank Declined</span>
                <XCircle className="w-4 h-4"/>
              </button>
              <button onClick={() => setRetryModal(null)} className="w-full py-2 text-xs text-[#565959] hover:underline cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        </div>)}
    </div>);
}
