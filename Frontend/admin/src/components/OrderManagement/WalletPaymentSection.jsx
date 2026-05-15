"use client";

import React from "react";
import { Wallet, CheckCircle, Clock, Copy, CreditCard } from "lucide-react";
import toast from "react-hot-toast";

const formatAmount = (amount) => `₹${Number(amount || 0).toFixed(2)}`;

const copyToClipboard = (text) => {
  navigator.clipboard.writeText(text);
  toast.success("Copied to clipboard");
};

/**
 * WalletPaymentSection - Minimalist Admin Version
 * Shows a clean summary of Wallet + Bank refunds for split orders.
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
      {/* Refund Error Alert */}
      {order.refundError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 text-rose-800 animate-in fade-in slide-in-from-top-1 duration-500">
          <div className="mt-0.5 p-1 bg-rose-100 rounded-lg"><CreditCard size={14} className="text-rose-600" /></div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-rose-500">Last Refund Attempt Failed</p>
            <p className="text-xs font-bold mt-0.5 leading-relaxed">{order.refundError}</p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border-2 border-indigo-100 overflow-hidden shadow-sm">
        <div className="px-5 py-3 bg-indigo-50/50 border-b border-indigo-100 flex justify-between items-center">
           <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-2">
             <Wallet size={16} /> Payment Tracker
           </h3>
           {isSplit && (
             <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">
               Split Payment Verified
             </span>
           )}
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between pb-4 border-b border-gray-100">
             <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-tighter">Original Total</p>
                <p className="text-xl font-black text-gray-900">₹{totalPaid.toFixed(2)}</p>
             </div>
             <div className="text-right">
                <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-tighter">Refunded</p>
                <p className="text-xl font-black text-emerald-600">₹{totalRefunded.toFixed(2)}</p>
             </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="p-3 bg-purple-50 rounded-lg border border-purple-100">
                <p className="text-[10px] font-bold text-purple-600 uppercase mb-1">Wallet</p>
                <p className="text-lg font-black text-purple-900">₹{walletAmountRefunded.toFixed(2)}</p>
             </div>
             <div className="p-3 bg-teal-50 rounded-lg border border-teal-100">
                <p className="text-[10px] font-bold text-teal-600 uppercase mb-1">Bank</p>
                <p className="text-lg font-black text-teal-900">₹{razorpayAmountRefunded.toFixed(2)}</p>
             </div>
          </div>

          <div className="pt-3 flex justify-between items-center text-sm font-bold text-gray-600">
             <span>Active Order Value:</span>
             <span className="text-gray-900 font-black tracking-tight">₹{remainingValue.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Action Button for Bank Refund */}
      {isSplit && (razorpayAmount - razorpayAmountRefunded) > 0.01 && (
         <div className="mt-4 p-3 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[10px] font-bold text-teal-800 uppercase">
                <CreditCard size={14} /> 
                <span>Bank Refund Pending: </span>
                <span className="text-sm font-black text-teal-900 ml-1">
                   ₹{(() => {
                      const allItems = [...(order.items || []), ...(order.cartItems || [])];
                      const cancelledSum = allItems
                        .filter(i => String(i.status).toUpperCase() === 'CANCELLED' || i.isCancelled)
                        .reduce((s, i) => s + (Number(i.lineTotal || (Number(i.price || 0) * (i.quantity || 1)))), 0);
                      return Math.max(0, cancelledSum - (Number(order.walletAmountRefunded || 0) + Number(order.razorpayAmountRefunded || 0))).toFixed(2);
                   })()}
                </span>
            </div>
            <button
                onClick={onProcessRefund}
                disabled={isUpdating}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:bg-teal-400 text-white text-[11px] font-bold rounded shadow-sm transition-all"
            >
                {isUpdating ? "Processing..." : "Process Refund"}
            </button>
         </div>
      )}
    </div>
  );
};

export default WalletPaymentSection;
