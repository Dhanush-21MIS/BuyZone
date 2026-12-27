"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingCart, CheckCircle2, Plus, Minus } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export default function CartPage() {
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
    const loadCart = async () => {
        setLoading(true);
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
    useEffect(() => {
        void loadCart();
    }, [user]);
    const updateQuantity = async (productId, quantity) => {
        await fetch(`/api/cart/${productId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ quantity }),
        });
        await loadCart();
        await refreshCart();
        showToast(quantity === 0 ? "Item removed" : "Cart updated", quantity === 0
            ? "Removed item from your BuyZone cart."
            : `Quantity set to ${quantity}.`, quantity === 0 ? "info" : "success");
    };
    if (!user && !loading) {
        return (<div className="max-w-[900px] mx-auto px-4 py-10">
        <div className="az-card p-10 text-center">
          <ShoppingCart className="w-10 h-10 text-[#0f1111] mx-auto mb-3"/>
          <h1 className="text-xl font-bold text-[#0f1111]">
            Your BuyZone Cart is empty
          </h1>
          <p className="text-xs text-[#565959] mt-1">
            Sign in to access your saved items.
          </p>
          <Link href="/login" className="mt-5 inline-block px-8 py-2 text-sm font-medium az-btn-cart">
            Sign in to your account
          </Link>
        </div>
      </div>);
    }
    const itemCount = items.reduce((s, i) => s + i.quantity, 0);
    return (<div className="max-w-[1400px] mx-auto px-2 sm:px-4 py-5">
      {loading ? (<div className="az-card p-8 text-sm text-[#565959]">Loading cart...</div>) : items.length === 0 ? (<div className="az-card p-12 text-center">
          <ShoppingCart className="w-10 h-10 text-[#888c8c] mx-auto mb-3"/>
          <p className="text-xl font-medium text-[#0f1111]">
            Your BuyZone Cart is empty.
          </p>
          <Link href="/" className="mt-4 inline-block px-8 py-2 text-sm font-medium az-btn-cart">
            Continue shopping
          </Link>
        </div>) : (<div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Shopping Cart */}
          <div className="lg:col-span-9 az-card p-5">
            <div className="flex items-end justify-between pb-3 border-b border-[#e7e7e7]">
              <h1 className="text-2xl font-medium text-[#0f1111]">
                Shopping Cart
              </h1>
              <span className="text-xs text-[#565959] hidden sm:inline">
                Price
              </span>
            </div>

            <div className="divide-y divide-[#e7e7e7]">
              {items.map((item) => (<div key={item.id} className="py-5 flex gap-4">
                  <Link href={`/product/${item.product.slug}`} className="shrink-0">
                    <img src={item.product.imageUrl} alt={item.product.title} className="w-28 h-28 object-cover bg-[#f7f7f7] border border-[#e7e7e7]"/>
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between gap-4">
                      <Link href={`/product/${item.product.slug}`} className="text-base font-medium text-[#0f1111] hover:text-[#c7511f]">
                        {item.product.title}
                      </Link>
                      <span className="text-lg font-bold text-[#0f1111] shrink-0 hidden sm:inline">
                        {formatINR(item.product.pricePaise)}
                      </span>
                    </div>
                    <p className="text-xs text-[#007600] font-medium mt-1">
                      In stock
                    </p>
                    <p className="text-xs text-[#565959] mt-0.5">
                      Eligible for FREE Shipping on orders above ₹299
                    </p>
                    <p className="text-base font-bold text-[#0f1111] mt-1 sm:hidden">
                      {formatINR(item.product.pricePaise)}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div className="inline-flex items-center rounded-full border-2 border-[#ffd814] bg-white px-1">
                        <button onClick={() => updateQuantity(item.productId, item.quantity - 1)} className="p-1.5 hover:bg-[#f0f2f2] rounded-full cursor-pointer">
                          <Minus className="w-3.5 h-3.5"/>
                        </button>
                        <span className="px-3 text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button onClick={() => updateQuantity(item.productId, item.quantity + 1)} disabled={item.quantity >= item.product.stock} className="p-1.5 hover:bg-[#f0f2f2] rounded-full cursor-pointer disabled:opacity-40">
                          <Plus className="w-3.5 h-3.5"/>
                        </button>
                      </div>
                      <button onClick={() => updateQuantity(item.productId, 0)} className="text-xs az-link cursor-pointer">
                        Delete
                      </button>
                    </div>
                  </div>
                </div>))}
            </div>

            <div className="pt-3 border-t border-[#e7e7e7] text-right text-lg text-[#0f1111]">
              Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"}):{" "}
              <strong className="font-bold">
                {formatINR(totals.subtotalPaise)}
              </strong>
            </div>
          </div>

          {/* Right Proceed to Buy Box */}
          <div className="lg:col-span-3 az-card p-5 lg:sticky lg:top-[110px] space-y-3">
            {totals.shippingPaise === 0 && (<p className="text-xs text-[#007600] flex items-start gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0"/>
                <span>
                  Your order is eligible for <strong>FREE Delivery</strong>.
                </span>
              </p>)}

            <div className="text-sm text-[#0f1111] space-y-1.5">
              <div className="flex justify-between">
                <span>Subtotal ({itemCount} items):</span>
                <span className="font-bold">{formatINR(totals.subtotalPaise)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#565959]">
                <span>GST (18%):</span>
                <span>{formatINR(totals.taxPaise)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#565959]">
                <span>Delivery:</span>
                <span>
                  {totals.shippingPaise === 0
                ? "FREE"
                : formatINR(totals.shippingPaise)}
                </span>
              </div>
              <div className="pt-2 border-t border-[#e7e7e7] flex justify-between text-base font-bold text-[#b12704]">
                <span>Order Total:</span>
                <span>{formatINR(totals.totalPaise)}</span>
              </div>
            </div>

            <Link href="/checkout" className="block w-full py-2.5 text-center text-sm font-medium az-btn-cart">
              Proceed to Buy
            </Link>
          </div>
        </div>)}
    </div>);
}
