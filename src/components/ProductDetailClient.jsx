"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, MapPin, ShieldCheck, Check, Lock } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export function ProductDetailClient({ product }) {
    const router = useRouter();
    const { user, refreshCart } = useApp();
    const { showToast } = useToast();
    const [busy, setBusy] = useState(null);
    const [added, setAdded] = useState(false);
    const [pincode, setPincode] = useState("");
    const [deliveryMsg, setDeliveryMsg] = useState(null);
    const [error, setError] = useState(null);
    const discountPct = product.mrpPaise > product.pricePaise
        ? Math.round(((product.mrpPaise - product.pricePaise) / product.mrpPaise) * 100)
        : 0;
    const addItem = async (mode) => {
        if (!user) {
            showToast("Sign in required", "Please sign in to continue.", "info");
            router.push("/login");
            return;
        }
        setBusy(mode);
        setError(null);
        try {
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId: product.id, quantity: 1 }),
            });
            if (!res.ok) {
                const d = await res.json();
                throw new Error(d.error || "Could not add item");
            }
            await refreshCart();
            if (mode === "buy") {
                showToast("Proceeding to Checkout", product.title, "info");
                router.push("/checkout");
            }
            else {
                setAdded(true);
                showToast("Added to Cart", product.title, "success");
                setTimeout(() => setAdded(false), 1800);
            }
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : "Action failed";
            setError(msg);
            showToast("Cart Error", msg, "error");
        }
        finally {
            setBusy(null);
        }
    };
    const checkPincode = () => {
        const clean = pincode.trim();
        if (!/^[0-9]{6}$/.test(clean)) {
            setDeliveryMsg("Enter a valid 6-digit Indian pincode.");
            return;
        }
        const eta = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
        setDeliveryMsg(`FREE delivery by ${eta} for pincode ${clean}`);
    };
    return (<div className="max-w-[1400px] mx-auto px-3 sm:px-6 py-4">
      <div className="text-xs text-[#565959] mb-3 flex items-center gap-1.5">
        <Link href="/" className="az-link">
          BuyZone
        </Link>
        <span>›</span>
        <Link href={`/?category=${encodeURIComponent(product.category)}`} className="az-link">
          {product.category}
        </Link>
        <span>›</span>
        <span className="truncate">{product.title}</span>
      </div>

      {/* Classic Amazon 3-Column Layout */}
      <div className="bg-white border border-[#e7e7e7] p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Product Image */}
        <div className="lg:col-span-5">
          <div className="aspect-square bg-[#f7f7f7] border border-[#e7e7e7] overflow-hidden">
            <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover"/>
          </div>
        </div>

        {/* Center: Details */}
        <div className="lg:col-span-4 space-y-3">
          <h1 className="text-xl sm:text-2xl font-normal text-[#0f1111] leading-snug">
            {product.title}
          </h1>

          <div className="flex items-center gap-2 pb-3 border-b border-[#e7e7e7]">
            <span className="text-sm font-medium text-[#0f1111]">
              {product.rating.toFixed(1)}
            </span>
            <div className="flex items-center">
              {Array.from({ length: 5 }).map((_, i) => (<Star key={i} className={`w-4 h-4 ${i < Math.round(product.rating)
                ? "fill-[#ffa41c] text-[#ffa41c]"
                : "text-[#d5d9d9]"}`}/>))}
            </div>
            <span className="text-xs az-link">BuyZone Assured</span>
          </div>

          <div className="pb-3 border-b border-[#e7e7e7]">
            <div className="flex items-baseline gap-2">
              {discountPct > 0 && (<span className="text-2xl font-light text-[#cc0c39]">
                  -{discountPct}%
                </span>)}
              <span className="text-3xl font-medium text-[#0f1111]">
                {formatINR(product.pricePaise)}
              </span>
            </div>
            {discountPct > 0 && (<p className="text-xs text-[#565959] mt-1">
                M.R.P.:{" "}
                <span className="line-through">
                  {formatINR(product.mrpPaise)}
                </span>
              </p>)}
            <p className="text-xs text-[#0f1111] mt-1">
              Exclusive of 18% GST (calculated on server at checkout)
            </p>
          </div>

          <div>
            <h2 className="text-sm font-bold text-[#0f1111] mb-1.5">
              About this item
            </h2>
            <p className="text-sm text-[#0f1111] leading-relaxed">
              {product.description}
            </p>
            <ul className="mt-3 space-y-1.5 text-xs text-[#565959] list-disc pl-4">
              <li>Verified Razorpay checkout with HMAC-SHA256 signature checks</li>
              <li>Protected against deducted-but-unconfirmed payments</li>
              <li>Instant live payment status check &amp; refund tracking</li>
            </ul>
          </div>
        </div>

        {/* Right: Classic Amazon Buy Box */}
        <div className="lg:col-span-3">
          <div className="border border-[#d5d9d9] rounded-[8px] p-4 space-y-3 bg-white lg:sticky lg:top-[110px]">
            <div className="text-2xl font-medium text-[#0f1111]">
              {formatINR(product.pricePaise)}
            </div>

            <p className="text-xs text-[#0f1111]">
              <span className="text-[#007185] font-medium">FREE delivery</span>{" "}
              on orders above ₹299
            </p>

            {/* Pincode check */}
            <div className="flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#565959] shrink-0"/>
              <input value={pincode} onChange={(e) => setPincode(e.target.value)} maxLength={6} placeholder="Enter pincode" className="flex-1 min-w-0 px-2 py-1 text-xs border border-[#888c8c] rounded-[3px] focus:outline-none focus:ring-1 focus:ring-[#007185]"/>
              <button type="button" onClick={checkPincode} className="text-xs az-link font-medium shrink-0 cursor-pointer">
                Check
              </button>
            </div>
            {deliveryMsg && (<p className="text-xs text-[#007600] font-medium">{deliveryMsg}</p>)}

            <p className={`text-sm font-medium ${product.stock > 0 ? "text-[#007600]" : "text-[#cc0c39]"}`}>
              {product.stock > 0 ? `In stock (${product.stock} left)` : "Out of stock"}
            </p>

            {error && (<div className="text-xs text-[#cc0c39] bg-rose-50 border border-[#cc0c39] px-2.5 py-1.5 rounded-[3px]">
                {error}
              </div>)}

            <button onClick={() => addItem("cart")} disabled={busy !== null || product.stock === 0} className={`w-full py-2.5 text-sm font-medium cursor-pointer transition ${added
            ? "bg-[#007600] text-white rounded-full"
            : "az-btn-cart disabled:opacity-50"}`}>
              {added ? (<span className="inline-flex items-center justify-center gap-1">
                  <Check className="w-4 h-4"/> Added to Cart
                </span>) : busy === "cart" ? ("Adding...") : ("Add to Cart")}
            </button>

            <button onClick={() => addItem("buy")} disabled={busy !== null || product.stock === 0} className="w-full py-2.5 text-sm font-medium az-btn-buy cursor-pointer disabled:opacity-50">
              {busy === "buy" ? "Opening checkout..." : "Buy Now"}
            </button>

            <div className="pt-2 border-t border-[#e7e7e7] space-y-1.5 text-xs text-[#565959]">
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-[#565959]"/>
                <span className="text-[#007185]">Secure transaction</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#007600]"/>
                <span>Sold &amp; protected by BuyZone</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>);
}
