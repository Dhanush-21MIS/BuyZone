"use client";
import Link from "next/link";
import { ShieldCheck, Lock, RefreshCw, FileText } from "lucide-react";
export function Footer() {
    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    return (<footer className="mt-10 text-white">
      <button onClick={scrollToTop} className="w-full py-3.5 bg-[#37475a] hover:bg-[#485769] text-xs font-medium text-white text-center cursor-pointer transition">
        Back to top
      </button>

      <div className="bg-[#232f3e]">
        <div className="max-w-[1100px] mx-auto px-6 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
          <div>
            <h4 className="font-bold text-sm text-white mb-3">Get to Know Us</h4>
            <ul className="space-y-2 text-[#ddd]">
              <li><Link href="/" className="hover:underline">About BuyZone</Link></li>
              <li><Link href="/orders" className="hover:underline">Your Orders</Link></li>
              <li><Link href="/cart" className="hover:underline">Shopping Cart</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-sm text-white mb-3">Payment Security</h4>
            <ul className="space-y-2 text-[#ddd]">
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#febd69]"/> Razorpay Verified
              </li>
              <li className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#febd69]"/> HMAC-SHA256 Checks
              </li>
              <li className="flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 text-[#febd69]"/> Auto Reconciliation
              </li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-sm text-white mb-3">Monitoring</h4>
            <ul className="space-y-2 text-[#ddd]">
              <li><Link href="/admin" className="hover:underline">Admin Log Manager</Link></li>
              <li className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#febd69]"/> Rotating /logs Files
              </li>
              <li>Crash &amp; Error Tracking</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-sm text-white mb-3">Payment Help</h4>
            <p className="text-[#ddd] leading-relaxed">
              Amount deducted but payment unsuccessful? Visit{" "}
              <Link href="/orders" className="text-[#febd69] hover:underline">
                Returns &amp; Orders
              </Link>{" "}
              and click <strong>Verify Status Now</strong> for live recovery.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-[#131921] border-t border-[#3a4553] py-6 px-4 text-center text-xs text-[#ccc]">
        <div className="flex items-center justify-center gap-1 mb-2">
          <span className="text-lg font-bold tracking-tight text-white">BuyZone</span>
          <span className="text-[11px] text-white/80">.in</span>
        </div>
        <p>© {new Date().getFullYear()} BuyZone.in • Protected E-Commerce Web App &amp; PWA</p>
      </div>
    </footer>);
}
