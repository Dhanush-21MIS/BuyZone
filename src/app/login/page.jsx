"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";
export default function LoginPage() {
    const router = useRouter();
    const { refreshAuth } = useApp();
    const { showToast } = useToast();
    const [mode, setMode] = useState("login");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        try {
            const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
            const payload = mode === "login" ? { email, password } : { name, email, password };
            const res = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Authentication failed");
            }
            await refreshAuth();
            showToast(mode === "login" ? "Welcome back!" : "Account created", `Signed in as ${data.user?.email}`, "success");
            router.push(data.user?.role === "ADMIN" ? "/admin" : "/");
            router.refresh();
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : "Something went wrong";
            setError(msg);
            showToast("Sign in failed", msg, "error");
        }
        finally {
            setLoading(false);
        }
    };
    const fillDemo = (role) => {
        setMode("login");
        if (role === "admin") {
            setEmail("admin@mykart.dev");
            setPassword("Admin@1234");
        }
        else {
            setEmail("demo@mykart.dev");
            setPassword("Demo@1234");
        }
    };
    return (<div className="min-h-[75vh] bg-white py-8 px-4">
      <div className="max-w-[360px] mx-auto">
        {/* Centered buyzon Logo */}
        <Link href="/" className="flex flex-col items-center mb-5">
          <div className="flex items-baseline">
            <span className="text-3xl font-bold tracking-tight text-[#0f1111]">
              BuyZone
            </span>
            <span className="text-sm text-[#565959] ml-0.5">.in</span>
          </div>
          <svg viewBox="0 0 88 12" className="w-[82px] h-[11px] -mt-1" fill="none">
            <path d="M4 3 Q44 13 80 3" stroke="#ff9900" strokeWidth="3" strokeLinecap="round"/>
            <path d="M75 1 L82 3 L78 9" stroke="#ff9900" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </Link>

        {/* Sign in Box */}
        <div className="border border-[#ddd] rounded-[8px] p-6 bg-white">
          <h1 className="text-2xl font-normal text-[#0f1111] mb-4">
            {mode === "login" ? "Sign in" : "Create account"}
          </h1>

          {error && (<div className="mb-4 text-xs text-[#cc0c39] bg-rose-50 border border-[#cc0c39] rounded-[4px] px-3 py-2">
              {error}
            </div>)}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (<div>
                <label className="block text-xs font-bold text-[#0f1111] mb-1">
                  Your name
                </label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" className="w-full px-3 py-2 text-sm border border-[#888c8c] rounded-[3px] focus:outline-none focus:ring-2 focus:ring-[#e77600]/40 focus:border-[#e77600]"/>
              </div>)}

            <div>
              <label className="block text-xs font-bold text-[#0f1111] mb-1">
                Email
              </label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#888c8c] rounded-[3px] focus:outline-none focus:ring-2 focus:ring-[#e77600]/40 focus:border-[#e77600]"/>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0f1111] mb-1">
                Password
              </label>
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#888c8c] rounded-[3px] focus:outline-none focus:ring-2 focus:ring-[#e77600]/40 focus:border-[#e77600]"/>
            </div>

            <button type="submit" disabled={loading} className="w-full py-2 text-sm font-medium rounded-[8px] bg-[#ffd814] hover:bg-[#f7ca00] border border-[#fcd200] text-[#0f1111] cursor-pointer disabled:opacity-60">
              {loading
            ? "Please wait..."
            : mode === "login"
                ? "Continue"
                : "Create your BuyZone account"}
            </button>
          </form>

          <p className="mt-4 text-[11px] text-[#565959] leading-relaxed">
            By continuing, you agree to BuyZone&apos;s secure payment &amp; audit
            logging policy.
          </p>

          <div className="mt-4 pt-3 border-t border-[#e7e7e7]">
            <p className="text-[11px] text-[#565959] mb-2 font-medium">
              Quick seeded test accounts:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => fillDemo("customer")} className="py-1.5 text-xs rounded-[6px] border border-[#d5d9d9] bg-[#f7fafa] hover:bg-[#eff1f1] text-[#0f1111] cursor-pointer">
                Fill Customer
              </button>
              <button type="button" onClick={() => fillDemo("admin")} className="py-1.5 text-xs rounded-[6px] border border-[#d5d9d9] bg-[#f7fafa] hover:bg-[#eff1f1] text-[#0f1111] cursor-pointer">
                Fill Admin
              </button>
            </div>
          </div>
        </div>

        <div className="relative my-5 text-center">
          <div className="border-t border-[#e7e7e7]"/>
          <span className="bg-white px-2 text-xs text-[#767676] relative -top-2.5">
            {mode === "login" ? "New to BuyZone?" : "Already have an account?"}
          </span>
        </div>

        <button type="button" onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
        }} className="w-full py-2 text-xs font-medium rounded-[8px] border border-[#d5d9d9] bg-white hover:bg-[#f7fafa] text-[#0f1111] shadow-xs cursor-pointer">
          {mode === "login"
            ? "Create your BuyZone account"
            : "Sign in to existing account"}
        </button>
      </div>
    </div>);
}
