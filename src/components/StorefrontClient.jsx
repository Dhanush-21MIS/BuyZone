"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Star, Check, ShieldCheck, RefreshCw } from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export function StorefrontClient() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlQuery = searchParams.get("q") || "";
    const urlCategory = searchParams.get("category") || "All";
    const { user, refreshCart } = useApp();
    const { showToast } = useToast();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([
        "All",
        "Electronics",
        "Fashion",
        "Home",
        "Accessories",
    ]);
    const [activeCategory, setActiveCategory] = useState(urlCategory);
    const [under299, setUnder299] = useState(false);
    const [topRated, setTopRated] = useState(false);
    const [sortBy, setSortBy] = useState("featured");
    const [loading, setLoading] = useState(true);
    const [addingId, setAddingId] = useState(null);
    const [addedId, setAddedId] = useState(null);
    const [error, setError] = useState(null);
    useEffect(() => {
        setActiveCategory(urlCategory || "All");
    }, [urlCategory]);
    const fetchProducts = async (cat, search, onlyUnder299, onlyTopRated, sort) => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (cat && cat !== "All")
                params.set("category", cat);
            if (search.trim())
                params.set("q", search.trim());
            if (onlyUnder299)
                params.set("maxPrice", "299");
            if (onlyTopRated)
                params.set("minRating", "4.5");
            if (sort && sort !== "featured")
                params.set("sort", sort);
            const res = await fetch(`/api/products?${params.toString()}`);
            if (!res.ok)
                throw new Error("Could not load catalog");
            const data = await res.json();
            setProducts(data.products || []);
            if (data.categories)
                setCategories(data.categories);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load products.");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void fetchProducts(activeCategory, urlQuery, under299, topRated, sortBy);
    }, [activeCategory, urlQuery, under299, topRated, sortBy]);
    const handleAddToCart = async (productId) => {
        if (!user) {
            showToast("Sign in required", "Please sign in to add items to your cart.", "info");
            router.push("/login");
            return;
        }
        setAddingId(productId);
        try {
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId, quantity: 1 }),
            });
            if (!res.ok) {
                const d = await res.json();
                throw new Error(d.error || "Could not add item");
            }
            await refreshCart();
            setAddedId(productId);
            const addedProd = products.find((p) => p.id === productId);
            showToast("Added to Cart", addedProd ? addedProd.title : "Item added to your cart.", "success");
            setTimeout(() => setAddedId(null), 1500);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : "Cart error";
            setError(msg);
            showToast("Could not add to cart", msg, "error");
        }
        finally {
            setAddingId(null);
        }
    };
    return (<div className="max-w-[1500px] mx-auto px-2 sm:px-4 pb-8">
      {/* Classic Amazon Hero Banner */}
      {!urlQuery && (<div className="bg-gradient-to-b from-[#232f3e] to-[#37475a] text-white px-6 sm:px-12 py-8 sm:py-12 mb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#febd69]">
                BuyZone Assured • Budget Store Under ₹500
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold mt-1 leading-tight">
                Everything Under ₹500 | Electronics, Fashion &amp; Home
              </h1>
              <p className="text-sm text-[#e6e6e6] mt-2">
                Free delivery over ₹299 • Instant verification if amount is ever
                deducted without confirmation.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs shrink-0">
              <span className="inline-flex items-center gap-1.5 bg-white text-[#0f1111] font-bold px-3 py-2 rounded-[4px]">
                <ShieldCheck className="w-4 h-4 text-[#007600]"/>
                Razorpay Verified
              </span>
              <span className="inline-flex items-center gap-1.5 bg-[#febd69] text-[#0f1111] font-bold px-3 py-2 rounded-[4px]">
                <RefreshCw className="w-4 h-4"/>
                Protected Refunds
              </span>
            </div>
          </div>
        </div>)}

      {/* Filter & Sort Bar */}
      <div className="az-card px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto">
          {categories.map((cat) => {
            const active = activeCategory === cat;
            return (<button key={cat} onClick={() => setActiveCategory(cat)} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition ${active
                    ? "bg-[#232f3e] text-white border-[#232f3e]"
                    : "bg-white text-[#0f1111] border-[#d5d9d9] hover:bg-[#f0f2f2]"}`}>
                {cat}
              </button>);
        })}
          <span className="h-5 w-[1px] bg-[#d5d9d9] mx-1 hidden sm:inline-block" />
          <button onClick={() => setUnder299((v) => !v)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition ${under299
                ? "bg-[#ffd814] text-[#0f1111] border-[#fcd200]"
                : "bg-white text-[#0f1111] border-[#d5d9d9] hover:bg-[#f0f2f2]"}`}>
            Under ₹299
          </button>
          <button onClick={() => setTopRated((v) => !v)} className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition ${topRated
                ? "bg-[#ffd814] text-[#0f1111] border-[#fcd200]"
                : "bg-white text-[#0f1111] border-[#d5d9d9] hover:bg-[#f0f2f2]"}`}>
            4.5★ &amp; Up
          </button>
        </div>
        <div className="flex items-center gap-3 ml-auto">
          <span className="text-xs text-[#565959] hidden sm:inline">
            {urlQuery ? (<>
                Results for <strong className="text-[#c7511f]">&ldquo;{urlQuery}&rdquo;</strong>{" "}
                ({products.length})
              </>) : (`${products.length} products`)}
          </span>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort products" className="px-2.5 py-1.5 text-xs font-medium bg-[#f0f2f2] border border-[#d5d9d9] rounded-[6px] text-[#0f1111] cursor-pointer focus:outline-none">
            <option value="featured">Sort by: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating_desc">Avg. Customer Review</option>
          </select>
        </div>
      </div>

      {error && (<div className="mb-4 bg-white border border-[#cc0c39] text-[#cc0c39] text-sm px-4 py-3">
          {error}
        </div>)}

      {/* Product Grid */}
      {loading ? (<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (<div key={i} className="az-card p-4 animate-pulse space-y-3">
              <div className="aspect-square bg-[#f0f2f2]"/>
              <div className="h-4 bg-[#f0f2f2] w-3/4"/>
              <div className="h-3 bg-[#f0f2f2] w-1/2"/>
              <div className="h-8 bg-[#f0f2f2] rounded-full w-full"/>
            </div>))}
        </div>) : products.length === 0 ? (<div className="az-card p-12 text-center">
          <p className="text-base font-bold text-[#0f1111]">
            No results found on BuyZone.
          </p>
          <p className="text-xs text-[#565959] mt-1">
            Try another keyword or make sure PostgreSQL is seeded with{" "}
            <code className="bg-[#f0f2f2] px-1">npm run db:setup</code>.
          </p>
        </div>) : (<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {products.map((product) => {
                const discountPct = product.mrpPaise > product.pricePaise
                    ? Math.round(((product.mrpPaise - product.pricePaise) /
                        product.mrpPaise) *
                        100)
                    : 0;
                const isAdded = addedId === product.id;
                return (<div key={product.id} className="az-card p-4 flex flex-col justify-between">
                <div>
                  <Link href={`/product/${product.slug}`} className="block aspect-square bg-[#f7f7f7] overflow-hidden mb-3">
                    <img src={product.imageUrl} alt={product.title} className="w-full h-full object-cover hover:scale-[1.03] transition-transform" loading="lazy"/>
                  </Link>

                  <Link href={`/product/${product.slug}`} className="text-sm font-medium text-[#0f1111] hover:text-[#c7511f] line-clamp-2 min-h-[2.5rem]">
                    {product.title}
                  </Link>

                  <div className="mt-1.5 flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (<Star key={i} className={`w-3.5 h-3.5 ${i < Math.round(product.rating)
                            ? "fill-[#ffa41c] text-[#ffa41c]"
                            : "text-[#d5d9d9]"}`}/>))}
                    <span className="text-xs az-link ml-1">
                      {product.rating.toFixed(1)}
                    </span>
                  </div>

                  {discountPct > 0 && (<div className="mt-2 flex items-center gap-2">
                      <span className="bg-[#cc0c39] text-white text-[11px] font-bold px-1.5 py-0.5 rounded-[2px]">
                        -{discountPct}%
                      </span>
                      <span className="text-[11px] font-bold text-[#cc0c39]">
                        Limited time deal
                      </span>
                    </div>)}

                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-xl font-medium text-[#0f1111]">
                      {formatINR(product.pricePaise)}
                    </span>
                    {discountPct > 0 && (<span className="text-xs text-[#565959]">
                        M.R.P.:{" "}
                        <span className="line-through">
                          {formatINR(product.mrpPaise)}
                        </span>
                      </span>)}
                  </div>

                  <p className="text-xs text-[#0f1111] mt-1">
                    {product.pricePaise >= 29900 ? (<>
                        <span className="font-bold text-[#007185]">FREE</span>{" "}
                        delivery by BuyZone
                      </>) : ("Standard delivery ₹49")}
                  </p>
                </div>

                <button onClick={() => handleAddToCart(product.id)} disabled={addingId === product.id || product.stock === 0} className={`mt-3 w-full py-2 text-xs font-medium cursor-pointer transition ${isAdded
                        ? "bg-[#007600] text-white rounded-full"
                        : "az-btn-cart disabled:opacity-50"}`}>
                  {isAdded ? (<span className="inline-flex items-center justify-center gap-1">
                      <Check className="w-3.5 h-3.5"/> Added to Cart
                    </span>) : product.stock === 0 ? ("Out of Stock") : addingId === product.id ? ("Adding...") : ("Add to Cart")}
                </button>
              </div>);
            })}
        </div>)}
    </div>);
}
