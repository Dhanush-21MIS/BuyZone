"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, ShoppingCart, MapPin, ShieldCheck, Menu } from "lucide-react";
import { useApp } from "@/components/AppProvider";
const SUBNAV_LINKS = [
    { label: "All", href: "/" },
    { label: "Electronics", href: "/?category=Electronics" },
    { label: "Fashion", href: "/?category=Fashion" },
    { label: "Home", href: "/?category=Home" },
    { label: "Accessories", href: "/?category=Accessories" },
    { label: "Today's Deals", href: "/" },
];
export function Navbar() {
    const router = useRouter();
    const { user, cartCount, logout } = useApp();
    const [search, setSearch] = useState("");
    const handleSearch = (e) => {
        e.preventDefault();
        const q = search.trim();
        router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
    };
    const handleLogout = async () => {
        await logout();
        router.push("/");
        router.refresh();
    };
    return (<header className="sticky top-0 z-40">
      {/* Main Amazon-style Dark Navy Bar */}
      <div className="bg-[#131921] text-white">
        <div className="max-w-[1500px] mx-auto px-3 sm:px-4 h-[60px] flex items-center gap-2 sm:gap-4">
          {/* buyzon Wordmark with curved orange smile arrow */}
          <Link href="/" className="shrink-0 px-1.5 py-1 border border-transparent hover:border-white rounded-[2px] leading-none">
            <div className="flex items-baseline">
              <span className="text-[22px] sm:text-[24px] font-bold tracking-tight text-white">
                BuyZone
              </span>
              <span className="text-[11px] text-white/85 ml-0.5">.in</span>
            </div>
            <svg viewBox="0 0 88 12" className="w-[74px] h-[10px] -mt-0.5" fill="none">
              <path d="M4 3 Q44 13 80 3" stroke="#ff9900" strokeWidth="2.6" strokeLinecap="round"/>
              <path d="M75 1 L82 3 L78 9" stroke="#ff9900" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </Link>

          {/* Deliver to */}
          <div className="hidden lg:flex items-center gap-1 px-2 py-1 border border-transparent hover:border-white rounded-[2px] shrink-0">
            <MapPin className="w-4 h-4 text-white/90 mt-2"/>
            <div className="leading-tight">
              <div className="text-[11px] text-[#ccc]">Delivering to India</div>
              <div className="text-[13px] font-bold text-white">
                Protected Delivery
              </div>
            </div>
          </div>

          {/* Search Bar with Amazon Amber Button */}
          <form onSubmit={handleSearch} className="flex-1 flex items-center h-[40px] rounded-[4px] overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#ff9900]">
            <span className="hidden sm:flex items-center px-3 h-full bg-[#e6e6e6] border-r border-[#cdcdcd] text-xs text-[#555]">
              All
            </span>
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search BuyZone.in" className="flex-1 px-3 text-sm text-[#0f1111] placeholder:text-[#565959] focus:outline-none min-w-0"/>
            <button type="submit" aria-label="Search" className="w-[45px] h-full bg-[#febd69] hover:bg-[#f3a847] text-[#131921] flex items-center justify-center shrink-0 cursor-pointer">
              <Search className="w-5 h-5 stroke-[2.2]"/>
            </button>
          </form>

          {/* Account & Sign in */}
          {user ? (<div className="hidden sm:flex items-center gap-2 shrink-0">
              <Link href="/orders" className="px-2 py-1 border border-transparent hover:border-white rounded-[2px] leading-tight">
                <div className="text-[11px] text-[#ccc] truncate max-w-[110px]">
                  Hello, {user.name.split(" ")[0]}
                </div>
                <div className="text-[13px] font-bold text-white">
                  Returns &amp; Orders
                </div>
              </Link>
              <button onClick={handleLogout} className="px-2 py-1.5 text-xs font-semibold text-[#febd69] border border-transparent hover:border-white rounded-[2px] cursor-pointer">
                Sign Out
              </button>
            </div>) : (<Link href="/login" className="px-2 py-1 border border-transparent hover:border-white rounded-[2px] leading-tight shrink-0">
              <div className="text-[11px] text-[#ccc]">Hello, sign in</div>
              <div className="text-[13px] font-bold text-white whitespace-nowrap">
                Account &amp; Lists
              </div>
            </Link>)}

          {/* Admin Logs */}
          {user?.role === "ADMIN" && (<Link href="/admin" className="hidden md:flex items-center gap-1 px-2.5 py-1.5 border border-[#febd69]/70 hover:border-[#febd69] rounded-[2px] text-xs font-bold text-[#febd69] shrink-0 whitespace-nowrap">
              <ShieldCheck className="w-4 h-4"/>
              Admin Logs
            </Link>)}

          {/* Cart */}
          <Link href="/cart" className="flex items-end gap-1 px-2 py-1 border border-transparent hover:border-white rounded-[2px] shrink-0">
            <div className="relative">
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[14px] font-bold text-[#f08804] leading-none">
                {cartCount}
              </span>
              <ShoppingCart className="w-7 h-7 text-white mt-1"/>
            </div>
            <span className="hidden sm:inline text-[13px] font-bold text-white pb-0.5">
              Cart
            </span>
          </Link>
        </div>
      </div>

      {/* Secondary Dark Slate Category Strip */}
      <div className="bg-[#232f3e] text-white text-[13px]">
        <div className="max-w-[1500px] mx-auto px-3 sm:px-4 h-[38px] flex items-center gap-1 overflow-x-auto">
          <Menu className="w-4 h-4 mr-1 shrink-0 hidden sm:block"/>
          {SUBNAV_LINKS.map((item) => (<Link key={item.label} href={item.href} className="px-2.5 py-1 border border-transparent hover:border-white rounded-[2px] whitespace-nowrap font-medium">
              {item.label}
            </Link>))}
          {user && (<Link href="/orders" className="sm:hidden px-2.5 py-1 border border-transparent hover:border-white rounded-[2px] whitespace-nowrap font-medium">
              Orders
            </Link>)}
          {user?.role === "ADMIN" && (<Link href="/admin" className="md:hidden px-2.5 py-1 border border-transparent hover:border-white rounded-[2px] whitespace-nowrap font-semibold text-[#febd69]">
              Logs
            </Link>)}
          <span className="ml-auto hidden lg:inline-flex items-center gap-1.5 text-xs text-[#febd69] font-medium whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5"/>
            Razorpay Protected Payments &amp; Auto-Reconciliation
          </span>
        </div>
      </div>
    </header>);
}
