"use client";
import React, { Component, useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
async function sendClientLog(payload) {
    try {
        await fetch("/api/logs/client", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...payload,
                path: typeof window !== "undefined" ? window.location.pathname : "/",
            }),
        });
    }
    catch {
        // Do not recurse on logging failure
    }
}
export function GlobalErrorListener() {
    useEffect(() => {
        const onError = (event) => {
            void sendClientLog({
                severity: "CRITICAL",
                category: "APP_CRASH",
                message: event.message || "Unhandled window error",
                stack: event.error?.stack,
                errorCode: "WINDOW_ERROR",
            });
        };
        const onRejection = (event) => {
            const reason = event.reason instanceof Error
                ? event.reason.message
                : String(event.reason || "Unhandled promise rejection");
            const stack = event.reason instanceof Error ? event.reason.stack : undefined;
            void sendClientLog({
                severity: "ERROR",
                category: "APP_CRASH",
                message: reason,
                stack,
                errorCode: "UNHANDLED_REJECTION",
            });
        };
        window.addEventListener("error", onError);
        window.addEventListener("unhandledrejection", onRejection);
        return () => {
            window.removeEventListener("error", onError);
            window.removeEventListener("unhandledrejection", onRejection);
        };
    }, []);
    return null;
}
export class ErrorBoundary extends Component {
    state = { hasError: false, message: "" };
    static getDerivedStateFromError(error) {
        return {
            hasError: true,
            message: error.message || "Something went wrong in the app.",
        };
    }
    componentDidCatch(error) {
        void sendClientLog({
            severity: "CRITICAL",
            category: "APP_CRASH",
            message: error.message || "React ErrorBoundary caught crash",
            stack: error.stack,
            errorCode: "REACT_BOUNDARY",
        });
    }
    render() {
        if (this.state.hasError) {
            return (<div className="min-h-[60vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 mx-auto flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6"/>
            </div>
            <h2 className="text-xl font-bold text-slate-900">
              Something went wrong
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              This error has been automatically logged to our monitoring system
              so our team can inspect and fix it.
            </p>
            <p className="mt-3 text-xs font-mono bg-slate-100 text-slate-700 p-2 rounded-lg break-all">
              {this.state.message}
            </p>
            <button onClick={() => window.location.reload()} className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition">
              <RotateCcw className="w-4 h-4"/>
              Reload App
            </button>
          </div>
        </div>);
        }
        return this.props.children;
    }
}
