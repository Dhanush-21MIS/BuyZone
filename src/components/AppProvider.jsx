"use client";
import React, { createContext, useCallback, useContext, useEffect, useState, } from "react";
const AppContext = createContext({
    user: null,
    authLoading: true,
    cartCount: 0,
    refreshAuth: async () => { },
    refreshCart: async () => { },
    logout: async () => { },
});
export function AppProvider({ children }) {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [cartCount, setCartCount] = useState(0);
    const refreshCart = useCallback(async () => {
        try {
            const res = await fetch("/api/cart", { cache: "no-store" });
            if (!res.ok) {
                setCartCount(0);
                return;
            }
            const data = await res.json();
            const count = Array.isArray(data.items)
                ? data.items.reduce((sum, item) => sum + item.quantity, 0)
                : 0;
            setCartCount(count);
        }
        catch {
            setCartCount(0);
        }
    }, []);
    const refreshAuth = useCallback(async () => {
        try {
            const res = await fetch("/api/auth/me", { cache: "no-store" });
            const data = await res.json();
            setUser(data.user || null);
            if (data.user) {
                await refreshCart();
            }
            else {
                setCartCount(0);
            }
        }
        catch {
            setUser(null);
        }
        finally {
            setAuthLoading(false);
        }
    }, [refreshCart]);
    const logout = useCallback(async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        setUser(null);
        setCartCount(0);
    }, []);
    useEffect(() => {
        void refreshAuth();
        if (typeof window !== "undefined" && "serviceWorker" in navigator) {
            navigator.serviceWorker.register("/sw.js").catch(() => { });
        }
    }, [refreshAuth]);
    return (<AppContext.Provider value={{ user, authLoading, cartCount, refreshAuth, refreshCart, logout }}>
      {children}
    </AppContext.Provider>);
}
export function useApp() {
    return useContext(AppContext);
}
