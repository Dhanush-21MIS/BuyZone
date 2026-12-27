import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { ErrorBoundary, GlobalErrorListener } from "@/components/ErrorReporter";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
export const metadata = {
    title: "BuyZone.in — Online Shopping Under ₹500 with Protected Payments",
    description: "Shop electronics, fashion, home & accessories under ₹500 on BuyZone with Razorpay-verified checkout, payment failure recovery, and dual audit logging.",
    manifest: "/manifest.json",
    icons: {
        icon: "/icon.svg",
        apple: "/icon.svg",
    },
};
export const viewport = {
    themeColor: "#131921",
    width: "device-width",
    initialScale: 1,
};
export default function RootLayout({ children, }) {
    return (<html lang="en">
      <body className="min-h-screen flex flex-col bg-[#e3e6e6] text-[#0f1111] antialiased">
        <ToastProvider>
          <AppProvider>
            <GlobalErrorListener />
            <Navbar />
            <main className="flex-1">
              <ErrorBoundary>{children}</ErrorBoundary>
            </main>
            <Footer />
          </AppProvider>
        </ToastProvider>
      </body>
    </html>);
}
