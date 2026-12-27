"use client";
import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
const ToastContext = createContext({
    showToast: () => { },
});
let toastIdCounter = 1;
export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const dismiss = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);
    const showToast = useCallback((title, message, type = "success") => {
        const id = toastIdCounter++;
        setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
        setTimeout(() => dismiss(id), 3500);
    }, [dismiss]);
    return (<ToastContext.Provider value={{ showToast }}>
      {children}

      {/* Floating Pop-Up Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)] pointer-events-none" aria-live="polite">
        {toasts.map((toast) => {
            const border = toast.type === "success"
                ? "border-l-[#007600]"
                : toast.type === "warning"
                    ? "border-l-[#ff9900]"
                    : toast.type === "error"
                        ? "border-l-[#cc0c39]"
                        : "border-l-[#007185]";
            const icon = toast.type === "success" ? (<CheckCircle2 className="w-5 h-5 text-[#007600] shrink-0"/>) : toast.type === "warning" ? (<AlertTriangle className="w-5 h-5 text-[#c45500] shrink-0"/>) : toast.type === "error" ? (<XCircle className="w-5 h-5 text-[#cc0c39] shrink-0"/>) : (<Info className="w-5 h-5 text-[#007185] shrink-0"/>);
            return (<div key={toast.id} className={`pointer-events-auto bg-white border border-[#d5d9d9] border-l-4 ${border} shadow-lg rounded-[4px] p-3 flex items-start gap-2.5`}>
              {icon}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[#0f1111]">{toast.title}</p>
                {toast.message && (<p className="text-[11px] text-[#565959] mt-0.5 leading-snug">
                    {toast.message}
                  </p>)}
              </div>
              <button onClick={() => dismiss(toast.id)} className="text-[#888c8c] hover:text-[#0f1111] cursor-pointer" aria-label="Dismiss notification">
                <X className="w-3.5 h-3.5"/>
              </button>
            </div>);
        })}
      </div>
    </ToastContext.Provider>);
}
export function useToast() {
    return useContext(ToastContext);
}
