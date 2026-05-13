"use client";

import React from "react";
import { Wallet, CheckCircle, Clock, XCircle, Copy, Building2 } from "lucide-react";
import toast from "react-hot-toast";

const formatDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  return dt.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatAmount = (amount) => `₹${Number(amount || 0).toFixed(2)}`;

const copyToClipboard = (text) => {
  navigator.clipboard.writeText(text);
  toast.success("Copied to clipboard");
};

const WalletField = ({ label, value, copyable = false, mono = false }) => (
  <div className="py-4 border-b border-gray-100 last:border-b-0 flex justify-between items-start gap-4">
    <span className="text-gray-600 text-sm font-medium shrink-0">{label}</span>
    <div className="flex items-center gap-2 text-right">
      {mono ? (
        <code className="text-sm font-mono bg-gray-50 px-2 py-1 rounded border border-gray-200 break-all">
          {value}
        </code>
      ) : (
        <span className="text-gray-900 text-sm font-medium">{value}</span>
      )}
      {copyable && value && value !== "—" && (
        <button
          onClick={() => copyToClipboard(value)}
          className="p-1 hover:bg-gray-100 rounded shrink-0"
          title="Copy"
        >
          <Copy size={14} className="text-gray-400" />
        </button>
      )}
    </div>
  </div>
);

/** Badge for wallet credit status */
const getWalletBadge = (walletRefunded) => {
  if (walletRefunded) {
    return {
      bg: "bg-emerald-50", border: "border-emerald-200",
      text: "text-emerald-800", dot: "bg-emerald-500",
      icon: <CheckCircle size={16} className="text-emerald-600" />,
      label: "Credited to Wallet ✓",
    };
  }
  return {
    bg: "bg-blue-50", border: "border-blue-200",
    text: "text-blue-800", dot: "bg-blue-500",
    icon: <Clock size={16} className="text-blue-600 animate-pulse" />,
    label: "Processing",
  };
};

/** Badge for bank/Razorpay credit status */
const getBankBadge = (refundCreditStatus, refundGatewayStatus) => {
  const credit = String(refundCreditStatus || "none").toLowerCase();
  const gateway = String(refundGatewayStatus || "").toLowerCase();

  if (credit === "credited") {
    return {
      bg: "bg-emerald-50", border: "border-emerald-200",
      text: "text-emerald-800", dot: "bg-emerald-500",
      icon: <CheckCircle size={16} className="text-emerald-600" />,
      label: "Credited to Bank Account ✓",
    };
  }
  if (credit === "pending_credit" || gateway === "processed") {
    return {
      bg: "bg-amber-50", border: "border-amber-200",
      text: "text-amber-800", dot: "bg-amber-500",
      icon: <Clock size={16} className="text-amber-600" />,
      label: "Pending Bank Credit (5-7 days)",
    };
  }
  if (credit === "none" || gateway === "processing" || gateway === "") {
    return {
      bg: "bg-blue-50", border: "border-blue-200",
      text: "text-blue-800", dot: "bg-blue-500",
      icon: <Clock size={16} className="text-blue-600 animate-pulse" />,
      label: "Processing",
    };
  }
  return {
    bg: "bg-gray-50", border: "border-gray-200",
    text: "text-gray-800", dot: "bg-gray-400",
    icon: null,
    label: String(refundCreditStatus || "Unknown"),
  };
};

/**
 * WalletPaymentSection
 * Shows two separate sub-sections for split orders:
 *   1. 💜 Wallet Refund  — instant, credited immediately on cancel
 *   2. 🏦 Bank Account Transfer — Razorpay refund, 5-7 working days
 */
const WalletPaymentSection = ({ order }) => {
  const walletAmount = Number(order?.walletAmount || 0);
  const razorpayAmount = Number(order?.razorpayAmount || 0);
  const walletAmountRefunded = Number(order?.walletAmountRefunded || 0);
  const razorpayAmountRefunded = Number(order?.razorpayAmountRefunded || 0);
  const hasCancelledItems = (order?.items || []).some(item => item.isCancelled);
  const totalPaid = walletAmount + razorpayAmount;
  const totalRefunded = walletAmountRefunded + razorpayAmountRefunded;
  const netPaid = totalPaid - totalRefunded;

  // Only render if wallet was actually used
  if (walletAmount <= 0) return null;

  const isSplit = walletAmount > 0 && razorpayAmount > 0;
  const walletRefunded = Boolean(order?.walletRefunded) || walletAmountRefunded >= walletAmount;
  const refundId = String(order?.refundId || "");
  const isWalletRefundId = refundId.startsWith("WALLET-");
  const refundCreditStatus = String(order?.refundCreditStatus || "none").toLowerCase();
  const refundGatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();
  const isCancelled = String(order?.status || "").toUpperCase() === "CANCELLED";

  const walletBadge = getWalletBadge(walletRefunded);
  const bankBadge = getBankBadge(refundCreditStatus, refundGatewayStatus);

  return (
    <div className="space-y-6">
      {/* ── 📊 Financial Overview (MNC Standard Ledger) ── */}
      <div className="bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-indigo-600 flex items-center justify-center shadow-indigo-100 shadow-lg">
              <Wallet size={20} className="text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Financial Summary</h3>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Payment & Refund Ledger</p>
            </div>
          </div>
          {isSplit && (
            <span className="px-3 py-1 bg-indigo-50 text-indigo-700 text-[10px] font-bold rounded-full border border-indigo-100 uppercase tracking-widest">
              Split Payment
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {/* Total Paid Column */}
          <div className="p-6 bg-white">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">Total Committed</p>
            <p className="text-2xl font-black text-slate-900">{formatAmount(totalPaid)}</p>
            <div className="mt-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500 font-medium">Wallet Portion</span>
                <span className="text-slate-900 font-bold">{formatAmount(walletAmount)}</span>
              </div>
              {isSplit && (
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 font-medium">Online (Bank)</span>
                  <span className="text-slate-900 font-bold">{formatAmount(razorpayAmount)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Refunded Column */}
          <div className="p-6 bg-emerald-50/30">
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-1">Total Refunded</p>
            <p className="text-2xl font-black text-emerald-700">{formatAmount(totalRefunded)}</p>
            <div className="mt-4 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-emerald-600 font-medium">Wallet Credited</span>
                <span className="text-emerald-700 font-bold">+{formatAmount(walletAmountRefunded)}</span>
              </div>
              {razorpayAmountRefunded > 0 && (
                <div className="flex justify-between text-xs">
                  <span className="text-emerald-600 font-medium">Bank Credited</span>
                  <span className="text-emerald-700 font-bold">+{formatAmount(razorpayAmountRefunded)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Net Column */}
          <div className="p-6 bg-slate-900">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1 text-indigo-300">Net Active Value</p>
            <p className="text-2xl font-black text-white">{formatAmount(netPaid)}</p>
            <p className="text-[10px] text-slate-400 mt-2 font-medium">Value of remaining items in order</p>
          </div>
        </div>
      </div>

      {/* ── Detailed Refund Streams ── */}
      {(isCancelled || hasCancelledItems) && (
        <div className="grid grid-cols-1 gap-6">
          {/* ── 💜 Wallet Refund Stream ── */}
          {(walletAmountRefunded > 0 || !walletRefunded) && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center">
                    <CheckCircle size={16} className="text-indigo-600" />
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm">Wallet Refund Stream</h4>
                </div>
                <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider border ${walletBadge.bg} ${walletBadge.text} ${walletBadge.border}`}>
                  {walletBadge.label}
                </span>
              </div>

              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <div>
                      <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">Amount Credited</p>
                      <p className="text-xl font-black text-indigo-600 mt-1">{formatAmount(walletAmountRefunded)}</p>
                   </div>
                   <div className="text-right text-xs text-slate-500 space-y-1 font-medium">
                      <p>Refund ID: <span className="font-bold text-slate-900">{refundId || "WALLET-CREDIT"}</span></p>
                      <p>Speed: <span className="text-emerald-600 font-bold italic">Instant</span></p>
                   </div>
                </div>

                {walletAmountRefunded > 0 ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-100 p-3 flex items-start gap-3">
                    <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle size={12} className="text-white" />
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-emerald-900">Settlement Complete</p>
                      <p className="text-emerald-700 mt-1">₹{walletAmountRefunded.toFixed(2)} has been added to the customer's wallet balance. They can use this for their next purchase immediately.</p>
                      {order?.refundCreditedAt && <p className="text-[10px] text-emerald-500 mt-1">Ref ID: {refundId} · {formatDate(order.refundCreditedAt)}</p>}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 flex items-start gap-3">
                    <Clock size={16} className="text-blue-600 mt-0.5 shrink-0 animate-pulse" />
                    <div className="text-xs">
                      <p className="font-bold text-blue-900">Credit in Progress</p>
                      <p className="text-blue-700 mt-1">Partial refund is being calculated and will reflect in the wallet history shortly.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── 🏦 Bank Transfer Stream ── */}
          {isSplit && (razorpayAmountRefunded > 0 || String(order.refundStatus || "").toLowerCase() === "processing") && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-teal-100 flex items-center justify-center">
                    <Building2 size={16} className="text-teal-600" />
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm">Bank Transfer Stream</h4>
                </div>
                <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider border ${bankBadge.bg} ${bankBadge.text} ${bankBadge.border}`}>
                  {bankBadge.label}
                </span>
              </div>

              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <div>
                      <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">Amount to Bank</p>
                      <p className="text-xl font-black text-teal-600 mt-1">{formatAmount(razorpayAmountRefunded)}</p>
                   </div>
                   <div className="text-right text-xs text-slate-500 space-y-1 font-medium">
                      <p>Payment ID: <span className="font-bold text-slate-900">{order?.razorpayPaymentId || "—"}</span></p>
                      <p>Method: <span className="font-bold text-slate-900">Source (Bank/UPI)</span></p>
                   </div>
                </div>

                <div className={`rounded-lg p-3 flex items-start gap-3 border ${
                  refundCreditStatus === "credited" ? "bg-emerald-50 border-emerald-100" : "bg-blue-50 border-blue-100"
                }`}>
                  {refundCreditStatus === "credited" ? (
                    <CheckCircle size={16} className="text-emerald-600 mt-0.5 shrink-0" />
                  ) : (
                    <Clock size={16} className="text-blue-600 mt-0.5 shrink-0 animate-pulse" />
                  )}
                  <div className="text-xs">
                    <p className={`font-bold ${refundCreditStatus === "credited" ? "text-emerald-900" : "text-blue-900"}`}>
                      {refundCreditStatus === "credited" ? "Bank Settlement Complete" : "Gateway Processing"}
                    </p>
                    <p className={`${refundCreditStatus === "credited" ? "text-emerald-700" : "text-blue-700"} mt-1`}>
                      {refundCreditStatus === "credited" 
                        ? `₹${razorpayAmountRefunded.toFixed(2)} has been successfully credited to the original payment source.`
                        : `Razorpay is routing ₹${razorpayAmountRefunded.toFixed(2)} back to the customer's bank account. This typically reflects in 5-7 working days.`
                      }
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default WalletPaymentSection;
