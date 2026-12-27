"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  Wallet,
  XCircle,
} from "lucide-react";
import { formatINR } from "@/lib/money";
import { useApp } from "@/components/AppProvider";
import { useToast } from "@/components/ToastProvider";

export default function AdminDashboardPage() {
  const { user, authLoading } = useApp();
  const { showToast } = useToast();
  const [tab, setTab] = useState("payments");
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [severityFilter, setSeverityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileLines, setFileLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(null);
  const [autoBusy, setAutoBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const ovRes = await fetch("/api/admin/overview", { cache: "no-store" });
      if (ovRes.ok) {
        const data = await ovRes.json();
        setOverview(data);
      }
      const params = new URLSearchParams();
      if (severityFilter) params.set("severity", severityFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      const logRes = await fetch(`/api/admin/logs?${params.toString()}`, {
        cache: "no-store",
      });
      if (logRes.ok) {
        const data = await logRes.json();
        setLogs(data.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [severityFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      void loadAll();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading, loadAll]);

  const openLogFile = async (fileName) => {
    setSelectedFile(fileName);
    const res = await fetch(
      `/api/admin/logs/file?name=${encodeURIComponent(fileName)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      setFileLines(data.lines || []);
    }
  };

  const runAutoReconcile = async () => {
    setAutoBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/auto-reconcile", { method: "POST" });
      const data = await res.json();
      setBanner(data.message || data.error || "Auto-reconciliation finished.");
      showToast(
        "Auto-Reconcile Complete",
        data.message || data.error,
        res.ok ? "success" : "error"
      );
      await loadAll();
    } finally {
      setAutoBusy(false);
    }
  };

  const reconcileAction = async (paymentId, action) => {
    setActionBusy(paymentId);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, action }),
      });
      const data = await res.json();
      setBanner(data.message || data.error || "Action completed.");
      showToast(
        "Reconciliation Updated",
        data.message || data.error,
        res.ok ? "success" : "error"
      );
      await loadAll();
    } finally {
      setActionBusy(null);
    }
  };

  const exportCsvUrl = () => {
    const params = new URLSearchParams();
    if (severityFilter) params.set("severity", severityFilter);
    if (categoryFilter) params.set("category", categoryFilter);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    return `/api/admin/logs/export?${params.toString()}`;
  };

  if (!authLoading && (!user || user.role !== "ADMIN")) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-12 text-center">
        <div className="az-card p-10">
          <ShieldAlert className="w-10 h-10 text-[#cc0c39] mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#0f1111]">
            Admin Access Required
          </h1>
          <p className="text-xs text-[#565959] mt-1">
            Sign in with{" "}
            <code className="bg-[#f0f2f2] px-1">admin@mykart.dev</code> to
            inspect BuyZone payment failures, reconciliation logs &amp; CSV
            exports.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block px-8 py-2 text-sm font-medium az-btn-cart"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto px-2 sm:px-4 py-5">
      {/* Amazon-style Dark Header Strip */}
      <div className="bg-[#232f3e] text-white px-5 py-4 mb-4 flex flex-wrap items-center justify-between gap-4 border border-[#131921]">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#febd69]" />
            BuyZone Payment &amp; Log Console
          </h1>
          <p className="text-xs text-[#ccc] mt-0.5">
            Monitor errors, crashes, failed payments, deducted-but-unconfirmed
            transactions &amp; rotating <code className="text-[#febd69]">/logs</code>{" "}
            files.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={runAutoReconcile}
            disabled={autoBusy}
            className="px-4 py-1.5 az-btn-buy text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${autoBusy ? "animate-spin" : ""}`} />
            {autoBusy ? "Reconciling..." : "Run Auto-Reconcile"}
          </button>
          <button
            onClick={loadAll}
            className="px-4 py-1.5 bg-white text-[#0f1111] border border-[#d5d9d9] rounded-full text-xs font-semibold hover:bg-[#f0f2f2] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {banner && (
        <div className="mb-4 bg-[#f7fafa] border border-[#007185] text-[#0f1111] text-xs px-4 py-2.5 font-medium">
          {banner}
        </div>
      )}

      {/* KPI Cards */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-4">
          <StatCard
            label="Verified Revenue"
            value={formatINR(overview.stats.revenuePaise)}
            color="text-[#007600]"
            icon={<Wallet className="w-4 h-4" />}
          />
          <StatCard
            label="Paid Orders"
            value={String(overview.stats.paidOrders)}
            color="text-[#007185]"
            icon={<CheckCircle2 className="w-4 h-4" />}
          />
          <StatCard
            label="Deducted / Stuck"
            value={String(overview.stats.stuckPayments)}
            color="text-[#c45500]"
            icon={<AlertTriangle className="w-4 h-4" />}
          />
          <StatCard
            label="Failed Payments"
            value={String(overview.stats.failedPayments)}
            color="text-[#cc0c39]"
            icon={<XCircle className="w-4 h-4" />}
          />
          <StatCard
            label="Critical Logs"
            value={String(overview.stats.criticalLogs)}
            color="text-[#cc0c39]"
            icon={<ShieldAlert className="w-4 h-4" />}
          />
          <StatCard
            label="Disk Log Files"
            value={String(overview.stats.logFileCount)}
            color="text-[#232f3e]"
            icon={<FileText className="w-4 h-4" />}
          />
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-[#d5d9d9] bg-white px-2 mb-4">
        {[
          ["payments", "Stuck & Failed Payments"],
          ["logs", "System & Error Logs (DB)"],
          ["files", "Log File Manager (/logs)"],
          ["reconcile", "Reconciliation & Webhooks"],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-3 text-xs font-bold border-b-2 cursor-pointer transition ${
              tab === id
                ? "border-[#e77600] text-[#0f1111]"
                : "border-transparent text-[#565959] hover:text-[#c7511f]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Problem Payments */}
      {tab === "payments" && overview && (
        <div className="az-card overflow-hidden">
          <div className="px-4 py-3 bg-[#f0f2f2] border-b border-[#d5d9d9] text-xs font-bold uppercase text-[#565959]">
            Failed, Pending &amp; Amount-Deducted Transactions
          </div>
          {overview.problemPayments.length === 0 ? (
            <p className="p-8 text-xs text-[#565959] text-center">
              All clear — no stuck or failed payments found.
            </p>
          ) : (
            <div className="divide-y divide-[#e7e7e7]">
              {overview.problemPayments.map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[#0f1111]">
                        {p.order.orderNumber}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-[2px] ${
                          p.status === "AMOUNT_DEDUCTED_UNCONFIRMED"
                            ? "bg-[#fcf5ee] text-[#c45500] border border-[#f5c28b]"
                            : p.status === "REFUNDED"
                              ? "bg-[#f7fafa] text-[#007185] border border-[#007185]/30"
                              : "bg-rose-50 text-[#cc0c39] border border-[#cc0c39]/40"
                        }`}
                      >
                        {p.status}
                      </span>
                      <span className="text-xs font-bold text-[#0f1111]">
                        {formatINR(p.amountPaise)}
                      </span>
                      {p.amountDeducted && (
                        <span className="text-[11px] font-semibold text-[#c45500]">
                          • Money Deducted
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#565959] mt-1">
                      {p.order.user.name} ({p.order.user.email}) •{" "}
                      {p.method || p.gateway} •{" "}
                      {new Date(p.updatedAt).toLocaleString()}
                    </p>
                    {p.errorDescription && (
                      <p className="text-xs text-[#cc0c39] mt-1">
                        {p.errorCode ? `[${p.errorCode}] ` : ""}
                        {p.errorDescription}
                      </p>
                    )}
                    {p.refundId && (
                      <p className="text-xs font-mono text-[#007185] mt-1">
                        Refund Ref: {p.refundId}
                      </p>
                    )}
                  </div>

                  {p.status !== "REFUNDED" && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        disabled={actionBusy === p.id}
                        onClick={() => reconcileAction(p.id, "MARK_PAID_RECOVERED")}
                        className="px-4 py-1.5 az-btn-cart text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Recover to PAID
                      </button>
                      <button
                        disabled={actionBusy === p.id}
                        onClick={() => reconcileAction(p.id, "INITIATE_REFUND")}
                        className="px-4 py-1.5 az-btn-buy text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Issue Refund
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* System & Error Logs (DB) + CSV Export */}
      {tab === "logs" && (
        <div className="az-card overflow-hidden">
          <div className="p-3 bg-[#f0f2f2] border-b border-[#d5d9d9] flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#565959] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search message, requestId, orderId, email..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-[#888c8c] rounded-[3px] text-xs focus:outline-none focus:border-[#e77600]"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-[#888c8c] rounded-[3px] text-xs bg-white"
            >
              <option value="">All Severities</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="ERROR">ERROR</option>
              <option value="WARN">WARN</option>
              <option value="INFO">INFO</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-[#888c8c] rounded-[3px] text-xs bg-white"
            >
              <option value="">All Categories</option>
              <option value="RECONCILIATION">RECONCILIATION</option>
              <option value="PAYMENT_FAILURE">PAYMENT_FAILURE</option>
              <option value="PAYMENT">PAYMENT</option>
              <option value="APP_CRASH">APP_CRASH</option>
              <option value="USER_ERROR">USER_ERROR</option>
              <option value="API_BUG">API_BUG</option>
              <option value="WEBHOOK">WEBHOOK</option>
              <option value="SECURITY">SECURITY</option>
              <option value="AUTH">AUTH</option>
            </select>
            <a
              href={exportCsvUrl()}
              className="px-3.5 py-1.5 az-btn-cart text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Export CSV
            </a>
          </div>

          <div className="divide-y divide-[#e7e7e7] max-h-[600px] overflow-y-auto">
            {logs.length === 0 ? (
              <p className="p-8 text-xs text-[#565959] text-center">
                No logs match your current filters.
              </p>
            ) : (
              logs.map((log) => (
                <details key={log.id} className="p-3.5 hover:bg-[#f7fafa]">
                  <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-[2px] ${
                          log.severity === "CRITICAL"
                            ? "bg-[#cc0c39] text-white"
                            : log.severity === "ERROR"
                              ? "bg-rose-50 text-[#cc0c39] border border-[#cc0c39]/40"
                              : log.severity === "WARN"
                                ? "bg-[#fcf5ee] text-[#c45500] border border-[#f5c28b]"
                                : "bg-[#f0f2f2] text-[#565959]"
                        }`}
                      >
                        {log.severity}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-[#232f3e] text-[#febd69] rounded-[2px]">
                        {log.category}
                      </span>
                      <span className="text-xs font-medium text-[#0f1111]">
                        {log.message}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-[#565959]">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </summary>
                  <div className="mt-2.5 p-3 bg-[#131921] text-white text-[11px] font-mono space-y-1 overflow-x-auto">
                    <div>requestId: {log.requestId}</div>
                    {log.userEmail && <div>user: {log.userEmail}</div>}
                    {log.orderId && <div>orderId: {log.orderId}</div>}
                    {log.errorCode && <div>errorCode: {log.errorCode}</div>}
                    {log.filePath && <div>logFile: {log.filePath}</div>}
                    {log.metadata != null && (
                      <pre className="mt-1 text-[#febd69]">
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    )}
                    {log.stack && (
                      <pre className="mt-1 text-rose-300 whitespace-pre-wrap">
                        {log.stack}
                      </pre>
                    )}
                  </div>
                </details>
              ))
            )}
          </div>
        </div>
      )}

      {/* Disk Log Files */}
      {tab === "files" && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="az-card overflow-hidden h-fit">
            <div className="px-4 py-2.5 bg-[#f0f2f2] border-b border-[#d5d9d9] text-xs font-bold uppercase text-[#565959]">
              Rotating Files (/logs)
            </div>
            {overview.logFiles.length === 0 ? (
              <p className="p-6 text-xs text-[#565959]">
                No log files written yet. Trigger any login, order, or payment
                action to generate JSONL files.
              </p>
            ) : (
              <div className="divide-y divide-[#e7e7e7]">
                {overview.logFiles.map((file) => (
                  <div
                    key={file.fileName}
                    className={`p-3 flex items-center justify-between gap-2 cursor-pointer ${
                      selectedFile === file.fileName
                        ? "bg-[#fcf5ee]"
                        : "hover:bg-[#f7fafa]"
                    }`}
                    onClick={() => openLogFile(file.fileName)}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-[#0f1111] truncate">
                        {file.fileName}
                      </p>
                      <p className="text-[11px] text-[#565959]">
                        {file.lineCount} lines •{" "}
                        {(file.sizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <a
                      href={`/api/admin/logs/file?name=${encodeURIComponent(
                        file.fileName
                      )}&download=1`}
                      onClick={(e) => e.stopPropagation()}
                      className="p-1.5 text-[#007185] hover:text-[#c7511f]"
                      title="Download log file"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-[#131921] border border-[#232f3e] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#232f3e] flex items-center justify-between text-xs text-[#febd69] font-mono">
              <span>{selectedFile || "Select a log file to inspect"}</span>
              {selectedFile && <span>Latest {fileLines.length} entries</span>}
            </div>
            <div className="p-4 max-h-[540px] overflow-auto text-[11px] font-mono text-emerald-300 space-y-2">
              {fileLines.length === 0 ? (
                <p className="text-[#ccc]">
                  Choose a file on the left to stream its sanitized JSONL lines.
                </p>
              ) : (
                fileLines.map((line, i) => (
                  <pre
                    key={i}
                    className="p-2.5 bg-[#0f1111] border border-[#3a4553] whitespace-pre-wrap break-all"
                  >
                    {line}
                  </pre>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reconciliation & Webhooks */}
      {tab === "reconcile" && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="az-card overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f0f2f2] border-b border-[#d5d9d9] text-xs font-bold uppercase text-[#565959]">
              Reconciliation Audit Trail
            </div>
            <div className="divide-y divide-[#e7e7e7]">
              {overview.reconciliationEvents.map((ev) => (
                <div key={ev.id} className="p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#0f1111]">
                      {ev.order.orderNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-[2px] ${
                        ev.resolved
                          ? "bg-green-50 text-[#007600]"
                          : "bg-[#fcf5ee] text-[#c45500]"
                      }`}
                    >
                      {ev.resolved ? "RESOLVED" : "OPEN"}
                    </span>
                  </div>
                  <p className="font-semibold text-[#007185] mt-1">
                    {ev.scenario}: {ev.previousStatus} → {ev.newStatus}
                  </p>
                  <p className="text-[#0f1111] mt-0.5">
                    Action: {ev.actionTaken}
                    {ev.resolvedBy ? ` • by ${ev.resolvedBy}` : ""}
                  </p>
                  {ev.note && (
                    <p className="text-[#565959] mt-0.5">{ev.note}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="az-card overflow-hidden">
            <div className="px-4 py-2.5 bg-[#f0f2f2] border-b border-[#d5d9d9] text-xs font-bold uppercase text-[#565959]">
              Razorpay Webhook Events
            </div>
            {overview.webhookEvents.length === 0 ? (
              <p className="p-6 text-xs text-[#565959]">
                No webhooks received yet. Configure{" "}
                <code className="bg-[#f0f2f2] px-1">
                  /api/payments/webhook
                </code>{" "}
                in your Razorpay Dashboard to receive real-time events.
              </p>
            ) : (
              <div className="divide-y divide-[#e7e7e7]">
                {overview.webhookEvents.map((wh) => (
                  <div key={wh.id} className="p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0f1111]">
                        {wh.eventType}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-[2px] ${
                          wh.signatureValid
                            ? "bg-green-50 text-[#007600]"
                            : "bg-rose-50 text-[#cc0c39]"
                        }`}
                      >
                        {wh.signatureValid ? "SIG VALID" : "SIG INVALID"}
                      </span>
                    </div>
                    <p className="text-[#565959] mt-1">
                      {wh.processingNote} •{" "}
                      {new Date(wh.receivedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color, icon }) {
  return (
    <div className="az-card p-3.5">
      <div className={`flex items-center gap-1.5 text-[11px] font-medium ${color}`}>
        {icon}
        <span className="text-[#565959]">{label}</span>
      </div>
      <p className="mt-1.5 text-xl font-bold text-[#0f1111]">{value}</p>
    </div>
  );
}
