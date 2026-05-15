"use client";

import React from "react";
import { Wallet, CheckCircle, Clock, XCircle, Copy, Building2, CreditCard, Unlock } from "lucide-react";
import toast from "react-hot-toast";
import { ADMIN_API_BASE_URL } from "../../lib/baseUrl";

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
const WalletPaymentSection = ({ 
  order, 
  onProcessRefund, 
  isUpdating, 
  canProcessRefund 
}) => {
  const walletAmount = Number(order?.walletAmount || 0);
  const razorpayAmount = Number(order?.razorpayAmount || 0);
  const walletAmountRefunded = Number(order?.walletAmountRefunded || 0);
  const razorpayAmountRefunded = Number(order?.razorpayAmountRefunded || 0);
  const totalPaid = walletAmount + razorpayAmount;
  const totalRefunded = walletAmountRefunded + razorpayAmountRefunded;
  const remainingValue = totalPaid - totalRefunded;

  if (totalPaid <= 0) return null;

  const isSplit = walletAmount > 0 && razorpayAmount > 0;
  const refundCreditStatus = String(order?.refundCreditStatus || "none").toLowerCase();

  return (
    <div className="space-y-4">
      {/* ── Direct Refund Tracker Card ── */}
      <div className="bg-white rounded-xl border-2 border-indigo-100 overflow-hidden shadow-sm">
        <div className="px-5 py-3 bg-indigo-50/50 border-b border-indigo-100 flex justify-between items-center">
           <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
             <Wallet size={16} /> Refund & Payment Tracker
           </h3>
           <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">
             Order Status: {String(order.status || "PLACED").toUpperCase()}
           </span>
        </div>

        <div className="p-5 space-y-4">
          {/* Main Totals */}
          <div className="flex items-center justify-between pb-4 border-b border-gray-100">
             <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Original Order Total</p>
                <p className="text-xl font-black text-gray-900">₹{totalPaid.toFixed(2)}</p>
             </div>
             <div className="text-right">
                <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter">Total Refunded So Far</p>
                <p className="text-xl font-black text-emerald-600">₹{totalRefunded.toFixed(2)}</p>
             </div>
          </div>

          {/* Refund Breakdown - Exactly what user asked for */}
          <div className="grid grid-cols-2 gap-4">
             <div className="p-3 bg-purple-50 rounded-lg border border-purple-100">
                <p className="text-[10px] font-bold text-purple-600 uppercase mb-1">Wallet Refunded</p>
                <p className="text-lg font-black text-purple-900">₹{walletAmountRefunded.toFixed(2)}</p>
                <p className="text-[9px] text-purple-500 mt-1">Credited to customer wallet</p>
             </div>
             <div className="p-3 bg-teal-50 rounded-lg border border-teal-100">
                <p className="text-[10px] font-bold text-teal-600 uppercase mb-1">Bank Refunded</p>
                <p className="text-lg font-black text-teal-900">₹{razorpayAmountRefunded.toFixed(2)}</p>
                <p className="text-[9px] text-teal-500 mt-1">
                   {refundCreditStatus === "credited" ? "Credited to Bank Account" : "Processing by Gateway"}
                </p>
             </div>
          </div>

          {/* Net Remaining */}
          <div className="pt-3 flex justify-between items-center text-sm font-bold text-gray-600">
             <span>Net Active Order Value:</span>
             <span className="text-gray-900">₹{remainingValue.toFixed(2)}</span>
          </div>
        </div>

        {/* Payment Source Reference (Small) & Ratio Analysis */}
        <div className="px-5 py-3 bg-gray-50 border-t border-gray-100">
           <div className="flex gap-4 text-[9px] text-gray-400 font-medium mb-2">
              <span>Paid via Wallet: ₹{walletAmount.toFixed(2)}</span>
              {isSplit && <span>Paid via Bank: ₹{razorpayAmount.toFixed(2)}</span>}
           </div>
           
           {isSplit && (
              <div className="flex items-center gap-2">
                 <div className="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden flex">
                    <div 
                       className="h-full bg-purple-500" 
                       style={{ width: `${(walletAmount / totalPaid * 100).toFixed(2)}%` }} 
                    />
                    <div 
                       className="h-full bg-teal-500" 
                       style={{ width: `${(razorpayAmount / totalPaid * 100).toFixed(2)}%` }} 
                    />
                 </div>
                 <span className="text-[8px] font-black text-gray-400 uppercase">
                    Ratio: {(walletAmount / totalPaid * 100).toFixed(0)} / {(razorpayAmount / totalPaid * 100).toFixed(0)}
                 </span>
              </div>
           )}
        </div>
      </div>

      {/* Actionable items for Bank refund if pending pool exists */}
      {isSplit && (razorpayAmount - razorpayAmountRefunded) > 0.01 && (
         <div className="mt-4 p-3 bg-teal-50 border border-teal-200 rounded-lg">
            <div className="flex items-center justify-between gap-3">
               <div className="flex items-center gap-2 text-[10px] font-bold text-teal-800 uppercase">
                  <CreditCard size={14} /> Bank Refund Pending
               </div>
               <button
                  onClick={onProcessRefund}
                  disabled={isUpdating}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-[11px] font-bold rounded shadow-sm transition-all"
               >
                  {isUpdating ? "Processing..." : "Process Bank Refund"}
               </button>
            </div>
            <p className="text-[10px] text-teal-600 mt-2 italic font-medium">
               Pending Cancellation Refund: ₹{(() => {
                  const allItems = [...(order.items || []), ...(order.cartItems || [])];
                  const cancelledSum = allItems
                    .filter(i => String(i.status).toUpperCase() === 'CANCELLED' || i.isCancelled)
                    .reduce((s, i) => s + (Number(i.lineTotal || (Number(i.price || 0) * (i.quantity || 1)))), 0);
                  return Math.max(0, cancelledSum - (Number(order.walletAmountRefunded || 0) + Number(order.razorpayAmountRefunded || 0))).toFixed(2);
               })()}
            </p>
         </div>
      )}

       {/* 🔍 DEBUG INVESTIGATION PANEL - FOR DEVLOPMENT ONLY */}
       <div className="mt-6 p-4 bg-gray-900 rounded-xl border border-gray-700 shadow-2xl">
          <h4 className="text-xs font-black text-emerald-400 uppercase tracking-widest mb-3 flex items-center gap-2">
             <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
             Investigation Debug Panel
          </h4>
          <div className="grid grid-cols-2 gap-y-2 text-[10px] font-mono">
             <div className="text-gray-500">Order ID:</div>
             <div className="text-emerald-500">{order._id}</div>
             <div className="text-gray-500">Bank Pool Paid:</div>
             <div className="text-white">₹{Number(order.razorpayAmount || 0).toFixed(2)}</div>
             <div className="text-gray-500">Bank Refunded (DB):</div>
             <div className="text-teal-400">₹{Number(order.razorpayAmountRefunded || 0).toFixed(2)}</div>
             <div className="text-gray-500">Wallet Refunded (DB):</div>
             <div className="text-purple-400">₹{Number(order.walletAmountRefunded || 0).toFixed(2)}</div>
             <div className="text-gray-500">Razorpay Refund ID:</div>
             <div className="text-blue-400">{order.razorpayRefundId || "NONE"}</div>
             <div className="text-gray-500">Gateway Status:</div>
             <div className="text-amber-400 uppercase">{order.refundGatewayStatus || "NULL"}</div>
             <div className="text-gray-500">Refund Gateway Amount:</div>
             <div className="text-teal-500">₹{Number(order.refundGatewayAmount || 0).toFixed(2)}</div>
             <div className="text-gray-500">Refund Wallet Amount:</div>
             <div className="text-purple-500">₹{Number(order.refundWalletAmount || 0).toFixed(2)}</div>
             <div className="text-gray-500">Last Error:</div>
             <div className="text-red-400 break-all">{order.refundError || "NO ERROR"}</div>
             <div className="text-emerald-500 font-bold border-t border-gray-800 mt-2 pt-2">Cancelled Sum:</div>
             <div className="text-emerald-400 font-bold border-t border-gray-800 mt-2 pt-2">
                ₹{(() => {
                   const allItems = [...(order.items || []), ...(order.cartItems || [])];
                   return allItems
                     .filter(i => String(i.status).toUpperCase() === 'CANCELLED' || i.isCancelled)
                     .reduce((s, i) => s + (Number(i.lineTotal || (Number(i.price || 0) * (i.quantity || 1)))), 0)
                     .toFixed(2);
                })()}
             </div>
             <div className="text-gray-500">Refunded Total:</div>
             <div className="text-white">₹{(Number(order.walletAmountRefunded || 0) + Number(order.razorpayAmountRefunded || 0)).toFixed(2)}</div>
          </div>
          
          <button 
             onClick={async () => {
                try {
                   const token = localStorage.getItem('adminToken');
                   const res = await fetch(`${ADMIN_API_BASE_URL}/payment/orders/${order._id}/unlock`, { 
                      method: 'POST',
                      headers: {
                         'Authorization': `Bearer ${token}`,
                         'Content-Type': 'application/json'
                      }
                   });
                   if (res.ok) toast.success("Order Unlocked! Now try Processing Refund.");
                   else toast.error("Failed to unlock order (Unauthorized or Error).");
                } catch (e) {
                   toast.error("Network error while unlocking.");
                }
             }}
             className="mt-4 w-full py-1.5 bg-red-600/20 hover:bg-red-600/40 text-red-400 text-[10px] font-bold rounded border border-red-900/50 transition-all uppercase tracking-widest"
          >
             🔓 Force Unlock Order (Fix Lock Error)
          </button>
       </div>
    </div>
  );
};

export default WalletPaymentSection;
