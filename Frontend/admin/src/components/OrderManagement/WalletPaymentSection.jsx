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

  // Only render if wallet was actually used
  if (walletAmount <= 0) return null;

  const isSplit = walletAmount > 0 && razorpayAmount > 0;
  const walletRefunded = Boolean(order?.walletRefunded);
  const refundId = String(order?.refundId || "");
  const isWalletRefundId = refundId.startsWith("WALLET-");
  const refundCreditStatus = String(order?.refundCreditStatus || "none").toLowerCase();
  const refundGatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();
  const isCancelled = String(order?.status || "").toUpperCase() === "CANCELLED";

  const walletBadge = getWalletBadge(walletRefunded);
  const bankBadge = getBankBadge(refundCreditStatus, refundGatewayStatus);

  return (
    <div className="space-y-6">
      {/* ── Payment Summary Card ── */}
      <div className="bg-white rounded-lg border border-purple-200">
        <div className="px-6 py-4 border-b border-purple-100 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">
            <Wallet size={16} className="text-purple-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Wallet Payment{isSplit ? " (Split)" : ""}
            </h3>
            <p className="text-xs text-gray-500">
              {isSplit
                ? "Part of this order was paid using wallet balance"
                : "This order was fully paid using wallet balance"}
            </p>
          </div>
        </div>

        <div className="px-6">
          <WalletField label="Paid via Wallet" value={formatAmount(walletAmount)} />
          {isSplit && (
            <WalletField label="Paid via UPI / Bank" value={formatAmount(razorpayAmount)} />
          )}
          <WalletField label="Total Order Amount" value={formatAmount(order?.totalAmt ?? 0)} />
          <WalletField
            label="User Wallet Balance (current)"
            value={formatAmount(order?.userWalletBalance ?? 0)}
          />
        </div>
      </div>

      {/* ── Refund Sections — show if any item is cancelled OR order is cancelled ── */}
      {(isCancelled || hasCancelledItems) && (
        <>
          {/* ── 💜 Wallet Refund Section ── */}
          {(walletAmountRefunded > 0 || !walletRefunded) && (
            <div className="bg-white rounded-lg border border-purple-200">
              <div className="px-6 py-4 border-b border-purple-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${walletBadge.bg}`}>
                    {walletBadge.icon}
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">💜 Wallet Refund</h3>
                    <p className="text-xs text-gray-500">Refunded instantly to customer's Kure Medi wallet</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${walletBadge.bg} ${walletBadge.text} ${walletBadge.border}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${walletBadge.dot}`} />
                  {walletBadge.label}
                </span>
              </div>

              <div className="px-6">
                <WalletField label="Total Refunded to Wallet" value={formatAmount(walletAmountRefunded)} />
                {walletAmountRefunded < walletAmount && (
                   <WalletField label="Remaining Wallet Pool" value={formatAmount(walletAmount - walletAmountRefunded)} />
                )}
                {(isWalletRefundId || refundId) && isSplit === false && (
                  <WalletField label="Refund ID" value={refundId || "—"} mono copyable={!!refundId} />
                )}
                {order?.refundCreditedAt && walletRefunded && (
                  <WalletField label="Last Credit At" value={formatDate(order.refundCreditedAt)} />
                )}
              </div>

              {/* Wallet Success Banner */}
              {walletAmountRefunded > 0 ? (
                <div className="mx-6 mb-6 mt-2 rounded-lg bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                  <CheckCircle size={18} className="text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Wallet Refund Successful</p>
                    <p className="text-sm text-emerald-700 mt-1">
                      {formatAmount(walletAmountRefunded)} has been credited back to the customer's wallet.
                      {order?.refundCreditedAt ? ` Last credit on ${formatDate(order.refundCreditedAt)}.` : ""}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mx-6 mb-6 mt-2 rounded-lg bg-blue-50 border border-blue-200 p-4 flex items-start gap-3">
                  <Clock size={18} className="text-blue-600 mt-0.5 shrink-0 animate-pulse" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">Wallet Refund In Progress</p>
                    <p className="text-sm text-blue-700 mt-1">
                      Wallet portion of cancelled items will be credited shortly.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── 🏦 Bank Account Transfer Section (split orders only) ── */}
          {isSplit && (razorpayAmountRefunded > 0 || String(order.refundStatus || "").toLowerCase() === "processing") && (
            <div className="bg-white rounded-lg border border-teal-200">
              <div className="px-6 py-4 border-b border-teal-100 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${bankBadge.bg}`}>
                    {bankBadge.icon ?? <Building2 size={16} className="text-teal-600" />}
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">🏦 Bank Account Transfer</h3>
                    <p className="text-xs text-gray-500">UPI portion refunded via Razorpay gateway (5-7 working days)</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${bankBadge.bg} ${bankBadge.text} ${bankBadge.border}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${bankBadge.dot}`} />
                  {bankBadge.label}
                </span>
              </div>

              <div className="px-6">
                <WalletField label="Total Refunded to Bank" value={formatAmount(razorpayAmountRefunded)} />
                {razorpayAmountRefunded < razorpayAmount && (
                   <WalletField label="Remaining Bank Pool" value={formatAmount(razorpayAmount - razorpayAmountRefunded)} />
                )}
                {order?.razorpayPaymentId && (
                  <WalletField label="Payment ID" value={order.razorpayPaymentId} mono copyable />
                )}
                {order?.razorpayRefundId && (
                  <WalletField label="Refund ID" value={order.razorpayRefundId} mono copyable />
                )}
                {refundGatewayStatus && (
                  <WalletField
                    label="Gateway Status"
                    value={refundGatewayStatus.charAt(0).toUpperCase() + refundGatewayStatus.slice(1)}
                  />
                )}
                <WalletField
                  label="Credit Status"
                  value={
                    refundCreditStatus === "credited"
                      ? "Credited to Bank ✓"
                      : refundCreditStatus === "pending_credit"
                        ? "Pending Credit (5-7 days)"
                        : "Processing"
                  }
                />
                {order?.refundExpectedCreditStartDate && refundCreditStatus !== "credited" && (
                  <WalletField
                    label="Expected Credit Window"
                    value={`${formatDate(order.refundExpectedCreditStartDate)} – ${formatDate(order.refundExpectedCreditEndDate)}`}
                  />
                )}
                {order?.refundCreditedAt && refundCreditStatus === "credited" && (
                  <WalletField label="Credited to Bank At" value={formatDate(order.refundCreditedAt)} />
                )}
              </div>

              {/* Bank Credit Banner */}
              {refundCreditStatus === "credited" ? (
                <div className="mx-6 mb-6 mt-2 rounded-lg bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                  <CheckCircle size={18} className="text-emerald-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">Amount Credited to Bank Account ✓</p>
                    <p className="text-sm text-emerald-700 mt-1">
                      {formatAmount(razorpayAmountRefunded)} has been successfully credited to the customer's bank account.
                    </p>
                  </div>
                </div>
              ) : refundGatewayStatus === "processed" || refundCreditStatus === "pending_credit" ? (
                <div className="mx-6 mb-6 mt-2 rounded-lg bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
                  <Clock size={18} className="text-amber-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-amber-900">Bank Transfer In Progress</p>
                    <p className="text-sm text-amber-700 mt-1">
                      {formatAmount(razorpayAmountRefunded)} has been processed by Razorpay and will be credited to the customer's bank account within 5-7 working days.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mx-6 mb-6 mt-2 rounded-lg bg-blue-50 border border-blue-200 p-4 flex items-start gap-3">
                  <Clock size={18} className="text-blue-600 mt-0.5 shrink-0 animate-pulse" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">Gateway Refund Processing</p>
                    <p className="text-sm text-blue-700 mt-1">
                      Razorpay is processing the refund of {formatAmount(razorpayAmountRefunded)}.
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default WalletPaymentSection;
