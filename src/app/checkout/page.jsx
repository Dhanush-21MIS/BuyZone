"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, CheckCircle2, AlertTriangle, XCircle, WifiOff, CreditCard, Smartphone, RefreshCw, } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export default function CheckoutPage() {
    const router = useRouter();
    const { user, refreshCart } = useApp();
    const { showToast } = useToast();
    const [items, setItems] = useState([]);
    const [totals, setTotals] = useState({
        subtotalPaise: 0,
        taxPaise: 0,
        shippingPaise: 0,
        totalPaise: 0,
    });
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [shippingName, setShippingName] = useState("");
    const [shippingPhone, setShippingPhone] = useState("");
    const [shippingAddress, setShippingAddress] = useState("");
    const [shippingCity, setShippingCity] = useState("");
    const [shippingPincode, setShippingPincode] = useState("");
    const [notes, setNotes] = useState("");
    const [idempotencyKey] = useState(() => `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
    const [activeCheckout, setActiveCheckout] = useState(null);
    const [method, setMethod] = useState("UPI");
    const [verifying, setVerifying] = useState(false);
    const [paymentResult, setPaymentResult] = useState(null);
    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch("/api/cart", { cache: "no-store" });
                const data = await res.json();
                setItems(data.items || []);
                if (data.totals)
                    setTotals(data.totals);
            }
            finally {
                setLoading(false);
            }
        };
        void load();
        if (user?.name && !shippingName)
            setShippingName(user.name);
    }, [user, shippingName]);
    const loadRazorpayScript = () => new Promise((resolve) => {
        if (typeof window !== "undefined" && window.Razorpay)
            return resolve(true);
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
    });
    const handleCreateOrder = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);
        try {
            const res = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    shippingName,
                    shippingPhone,
                    shippingAddress,
                    shippingCity,
                    shippingPincode,
                    notes,
                    idempotencyKey,
                }),
            });
            const data = await res.json();
            if (!res.ok)
                throw new Error(data.error || "Could not create order");
            const checkout = {
                orderId: data.order.id,
                orderNumber: data.order.orderNumber,
                totalPaise: data.order.totalPaise,
                gatewayOrderId: data.payment.gatewayOrderId,
                gatewayMode: data.gatewayMode,
                razorpayKeyId: data.razorpayKeyId,
            };
            if (checkout.gatewayMode === "RAZORPAY" && checkout.razorpayKeyId) {
                const loaded = await loadRazorpayScript();
                if (!loaded || !window.Razorpay) {
                    throw new Error("Could not load Razorpay Checkout SDK.");
                }
                const rzp = new window.Razorpay({
                    key: checkout.razorpayKeyId,
                    amount: checkout.totalPaise,
                    currency: "INR",
                    name: "BuyZone",
                    description: `Order ${checkout.orderNumber}`,
                    order_id: checkout.gatewayOrderId,
                    prefill: {
                        name: shippingName,
                        email: user?.email || "",
                        contact: shippingPhone,
                    },
                    theme: { color: "#131921" },
                    handler: async (response) => {
                        await verifyRealPayment(checkout, response);
                    },
                });
                rzp.open();
            }
            else {
                setActiveCheckout(checkout);
            }
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Checkout failed");
        }
        finally {
            setSubmitting(false);
        }
    };
    const verifyRealPayment = async (checkout, response) => {
        setVerifying(true);
        try {
            const res = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    orderId: checkout.orderId,
                    gatewayOrderId: response.razorpay_order_id,
                    gatewayPaymentId: response.razorpay_payment_id,
                    gatewaySignature: response.razorpay_signature,
                }),
            });
            const data = await res.json();
            if (res.ok) {
                await refreshCart();
                showToast("Order Confirmed!", `Order ${checkout.orderNumber} paid securely.`, "success");
                setPaymentResult({
                    type: "success",
                    title: "Order placed, thank you!",
                    message: "Confirmation verified securely with Razorpay.",
                    orderId: checkout.orderId,
                    orderNumber: checkout.orderNumber,
                    ref: data.paymentId,
                });
            }
            else {
                showToast("Payment Failed", data.message || "No money was deducted.", "error");
                setPaymentResult({
                    type: "failed",
                    title: "Verification Failed",
                    message: data.error || "Could not verify payment signature.",
                    orderId: checkout.orderId,
                    orderNumber: checkout.orderNumber,
                });
            }
        }
        finally {
            setVerifying(false);
        }
    };
    const runSimulatorScenario = async (scenario) => {
        if (!activeCheckout)
            return;
        setVerifying(true);
        try {
            const res = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    orderId: activeCheckout.orderId,
                    gatewayOrderId: activeCheckout.gatewayOrderId,
                    method,
                    simulatorScenario: scenario,
                }),
            });
            const data = await res.json();
            if (data.status === "CAPTURED") {
                await refreshCart();
                showToast("Order Confirmed!", `Order ${activeCheckout.orderNumber} verified via HMAC.`, "success");
                setPaymentResult({
                    type: "success",
                    title: "Order placed, thank you!",
                    message: "Payment signature verified via HMAC-SHA256. Your cart is cleared and stock reserved.",
                    orderId: activeCheckout.orderId,
                    orderNumber: activeCheckout.orderNumber,
                    ref: data.paymentId,
                });
            }
            else if (data.status === "AMOUNT_DEDUCTED_UNCONFIRMED") {
                showToast("Amount Deducted — Pending", "Click Verify Status Now to track recovery or refund.", "warning");
                setPaymentResult({
                    type: "deducted",
                    title: "Amount Deducted — Confirmation Pending",
                    message: data.message,
                    orderId: activeCheckout.orderId,
                    orderNumber: activeCheckout.orderNumber,
                    ref: data.bankRef,
                });
            }
            else if (data.status === "PENDING") {
                showToast("Network Interrupted", "Please verify status before retrying.", "info");
                setPaymentResult({
                    type: "pending",
                    title: "Network Interrupted",
                    message: data.message,
                    orderId: activeCheckout.orderId,
                    orderNumber: activeCheckout.orderNumber,
                });
            }
            else {
                showToast("Payment Failed", data.message || "No money was deducted.", "error");
                setPaymentResult({
                    type: "failed",
                    title: "Payment Unsuccessful",
                    message: data.message || "Payment failed. No money was deducted.",
                    orderId: activeCheckout.orderId,
                    orderNumber: activeCheckout.orderNumber,
                });
            }
            setActiveCheckout(null);
        }
        finally {
            setVerifying(false);
        }
    };
    const handleCheckStatusNow = async () => {
        if (!paymentResult)
            return;
        setVerifying(true);
        try {
            const res = await fetch("/api/payments/check-status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: paymentResult.orderId }),
            });
            const data = await res.json();
            setPaymentResult((prev) => prev ? { ...prev, message: data.message || prev.message } : prev);
        }
        finally {
            setVerifying(false);
        }
    };
    if (paymentResult) {
        const color = paymentResult.type === "success"
            ? "text-[#007600]"
            : paymentResult.type === "deducted"
                ? "text-[#c45500]"
                : paymentResult.type === "pending"
                    ? "text-[#007185]"
                    : "text-[#cc0c39]";
        return (<div className="max-w-[560px] mx-auto px-3 py-10">
        <div className="az-card p-8 text-center">
          <div className={`mx-auto w-fit ${color}`}>
            {paymentResult.type === "success" ? (<CheckCircle2 className="w-12 h-12"/>) : paymentResult.type === "deducted" ? (<AlertTriangle className="w-12 h-12"/>) : paymentResult.type === "pending" ? (<WifiOff className="w-12 h-12"/>) : (<XCircle className="w-12 h-12"/>)}
          </div>
          <h1 className={`mt-3 text-xl font-bold ${color}`}>
            {paymentResult.title}
          </h1>
          <p className="mt-2 text-sm text-[#0f1111]">{paymentResult.message}</p>

          <div className="mt-5 bg-[#f0f2f2] border border-[#d5d9d9] p-3 text-xs text-left space-y-1 font-mono">
            <div className="flex justify-between">
              <span className="text-[#565959]">Order #:</span>
              <span className="font-semibold text-[#0f1111]">
                {paymentResult.orderNumber}
              </span>
            </div>
            {paymentResult.ref && (<div className="flex justify-between">
                <span className="text-[#565959]">Reference:</span>
                <span className="text-[#0f1111]">{paymentResult.ref}</span>
              </div>)}
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            {(paymentResult.type === "deducted" ||
                paymentResult.type === "pending") && (<button onClick={handleCheckStatusNow} disabled={verifying} className="w-full py-2.5 az-btn-buy text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer">
                <RefreshCw className={`w-4 h-4 ${verifying ? "animate-spin" : ""}`}/>
                Money Deducted? Verify Status Now
              </button>)}
            <Link href="/orders" className="w-full py-2.5 az-btn-cart text-sm font-medium">
              View Your Orders
            </Link>
            <button onClick={() => router.push("/")} className="w-full py-2 rounded-full border border-[#d5d9d9] text-[#0f1111] text-sm hover:bg-[#f7fafa] cursor-pointer">
              Continue Shopping
            </button>
          </div>
        </div>
      </div>);
    }
    if (!loading && !user) {
        return (<div className="max-w-[540px] mx-auto px-4 py-12 text-center">
        <div className="az-card p-10">
          <p className="text-sm font-medium text-[#0f1111]">
            Please sign in to proceed to checkout.
          </p>
          <Link href="/login" className="mt-4 inline-block px-8 py-2 text-sm font-medium az-btn-cart">
            Sign in
          </Link>
        </div>
      </div>);
    }
    return (<div className="max-w-[1200px] mx-auto px-2 sm:px-4 py-5">
      <h1 className="text-2xl font-medium text-[#0f1111] mb-4">
        Checkout ({items.reduce((s, i) => s + i.quantity, 0)} items)
      </h1>

      {error && (<div className="mb-3 az-card border-[#cc0c39] px-4 py-3 text-sm text-[#cc0c39] bg-rose-50">
          {error}
        </div>)}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleCreateOrder} className="lg:col-span-8 az-card p-5 space-y-4">
          <h2 className="text-lg font-bold text-[#c45500] pb-2 border-b border-[#e7e7e7]">
            1 &nbsp; Delivery address
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Full name</label>
              <input required value={shippingName} onChange={(e) => setShippingName(e.target.value)} className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Mobile number</label>
              <input required value={shippingPhone} onChange={(e) => setShippingPhone(e.target.value)} placeholder="10-digit mobile number" className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              Flat, House no., Building, Street
            </label>
            <input required value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Town / City</label>
              <input required value={shippingCity} onChange={(e) => setShippingCity(e.target.value)} className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Pincode</label>
              <input required value={shippingPincode} onChange={(e) => setShippingPincode(e.target.value)} placeholder="6 digits [0-9] PIN code" className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">
              Delivery instructions (optional)
            </label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 border border-[#888c8c] rounded-[3px] text-sm focus:border-[#e77600] focus:outline-none"/>
          </div>

          <div className="pt-3 border-t border-[#e7e7e7] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-[#565959] font-mono">
              Idempotency: {idempotencyKey.slice(0, 16)}...
            </span>
            <button type="submit" disabled={submitting || items.length === 0} className="px-8 py-2.5 az-btn-cart text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-50">
              <ShieldCheck className="w-4 h-4 text-[#007600]"/>
              {submitting
            ? "Creating order..."
            : `Pay ${formatINR(totals.totalPaise)} with Razorpay`}
            </button>
          </div>
        </form>

        {/* Right Order Summary */}
        <div className="lg:col-span-4 az-card p-5 lg:sticky lg:top-[110px]">
          <h2 className="text-base font-bold text-[#0f1111] mb-3">
            Order Summary
          </h2>
          <div className="space-y-2 text-xs text-[#565959] pb-3 border-b border-[#e7e7e7]">
            {items.map((ci) => (<div key={ci.id} className="flex justify-between gap-2">
                <span className="truncate text-[#0f1111]">
                  {ci.product.title} × {ci.quantity}
                </span>
                <span className="shrink-0 text-[#0f1111]">
                  {formatINR(ci.product.pricePaise * ci.quantity)}
                </span>
              </div>))}
          </div>
          <div className="pt-3 space-y-1.5 text-xs text-[#0f1111]">
            <div className="flex justify-between">
              <span>Items:</span>
              <span>{formatINR(totals.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>GST (18%):</span>
              <span>{formatINR(totals.taxPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery:</span>
              <span>
                {totals.shippingPaise === 0
            ? "FREE"
            : formatINR(totals.shippingPaise)}
              </span>
            </div>
            <div className="pt-2 border-t border-[#e7e7e7] flex justify-between text-lg font-bold text-[#b12704]">
              <span>Order Total:</span>
              <span>{formatINR(totals.totalPaise)}</span>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-[#565959]">
            Server recalculates all prices &amp; verifies payment signature before
            confirming your order.
          </p>
        </div>
      </div>

      {/* Simulator Modal */}
      {activeCheckout && (<div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-[8px] max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-[#131921] p-4 text-white flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase text-[#febd69] font-bold">
                  BuyZone • Razorpay Simulator
                </p>
                <h3 className="text-lg font-bold">
                  {formatINR(activeCheckout.totalPaise)}
                </h3>
              </div>
              <span className="text-xs font-mono bg-white/15 px-2 py-1 rounded-[2px]">
                {activeCheckout.orderNumber}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                {["UPI", "CARD", "NETBANKING"].map((m) => (<button key={m} type="button" onClick={() => setMethod(m)} className={`py-2 rounded-[4px] border flex items-center justify-center gap-1.5 ${method === m
                    ? "border-[#e77600] bg-[#fcf5ee] text-[#0f1111]"
                    : "border-[#d5d9d9] text-[#565959]"}`}>
                    {m === "UPI" ? (<Smartphone className="w-3.5 h-3.5"/>) : (<CreditCard className="w-3.5 h-3.5"/>)}
                    {m}
                  </button>))}
              </div>

              <div className="space-y-2">
                <button disabled={verifying} onClick={() => runSimulatorScenario("SUCCESS")} className="w-full py-2.5 px-4 az-btn-cart text-sm font-semibold flex items-center justify-between cursor-pointer">
                  <span>Pay &amp; Confirm Success</span>
                  <CheckCircle2 className="w-4 h-4 text-[#007600]"/>
                </button>
                <button disabled={verifying} onClick={() => runSimulatorScenario("AMOUNT_DEDUCTED_CALLBACK_FAILED")} className="w-full py-2.5 px-4 az-btn-buy text-sm font-semibold flex items-center justify-between cursor-pointer">
                  <span>Amount Deducted, Payment Unsuccessful</span>
                  <AlertTriangle className="w-4 h-4"/>
                </button>
                <button disabled={verifying} onClick={() => runSimulatorScenario("BANK_DECLINED")} className="w-full py-2.5 px-4 rounded-full bg-rose-50 border border-[#cc0c39] text-[#cc0c39] text-sm font-semibold flex items-center justify-between cursor-pointer">
                  <span>Simulate Bank Declined</span>
                  <XCircle className="w-4 h-4"/>
                </button>
                <button disabled={verifying} onClick={() => runSimulatorScenario("NETWORK_DROP")} className="w-full py-2.5 px-4 rounded-full bg-[#f0f2f2] border border-[#d5d9d9] text-[#0f1111] text-sm font-semibold flex items-center justify-between cursor-pointer">
                  <span>Simulate Network Drop Mid-Payment</span>
                  <WifiOff className="w-4 h-4"/>
                </button>
                <button disabled={verifying} onClick={() => runSimulatorScenario("USER_CANCELLED")} className="w-full py-2 text-xs font-medium text-[#565959] hover:underline cursor-pointer">
                  Cancel Checkout Window
                </button>
              </div>
            </div>
          </div>
        </div>)}
    </div>);
}
