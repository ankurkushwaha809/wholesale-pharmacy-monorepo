"use client";

import React, { useState, useEffect } from "react";
import { RefreshCw, AlertCircle, Check, Clock, XCircle, Copy, FileText } from "lucide-react";
import toast from "react-hot-toast";
import axios from "axios";

const RazorpayRefundSection = ({ orderId, baseURL, order }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchRazorpayDetails = async (showToast = false) => {
    try {
      setLoading(!showToast);
      setRefreshing(showToast);
      setError(null);

      const token = localStorage.getItem("adminToken") || localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const response = await axios.get(
        `${baseURL}/payment/orders/${orderId}/razorpay-details`,
        { headers }
      );

      setData(response.data);
      if (showToast) {
        toast.success("Razorpay details refreshed");
      }
    } catch (err) {
      const message = err?.response?.data?.message || err?.message || "Failed to fetch Razorpay details";
      setError(message);
      if (showToast) {
        toast.error(message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (orderId) {
      fetchRazorpayDetails();
    }
  }, [orderId]);

  const formatDate = (dateString) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDateShort = (dateString) => {
    if (!dateString) return "—";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatAmount = (amount) => {
    return `₹${Number(amount || 0).toFixed(2)}`;
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  };

  const getStatusBadge = (status) => {
    switch (String(status || "").toLowerCase()) {
      case "captured":
      case "processed":
        return {
          bg: "bg-emerald-50",
          text: "text-emerald-700",
          dotColor: "bg-emerald-500",
          label: "Processed",
        };
      case "pending":
      case "created":
      case "processing":
        return {
          bg: "bg-blue-50",
          text: "text-blue-700",
          dotColor: "bg-blue-500",
          label: "Processing",
        };
      case "pending_credit":
        return {
          bg: "bg-amber-50",
          text: "text-amber-700",
          dotColor: "bg-amber-500",
          label: "Pending Credit",
        };
      case "credited":
      case "completed":
        return {
          bg: "bg-emerald-50",
          text: "text-emerald-700",
          dotColor: "bg-emerald-500",
          label: "Credited",
        };
      case "failed":
        return {
          bg: "bg-red-50",
          text: "text-red-700",
          dotColor: "bg-red-500",
          label: "Failed",
        };
      default:
        return {
          bg: "bg-gray-50",
          text: "text-gray-700",
          dotColor: "bg-gray-500",
          label: String(status || "Unknown"),
        };
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-6">
          <div className="flex items-center gap-2 text-gray-500">
            <RefreshCw size={16} className="animate-spin" />
            Loading Razorpay details...
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-6">
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 mb-4">
            <div className="flex items-start gap-3">
              <AlertCircle size={18} className="text-red-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-900">Error</p>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          </div>
          <button
            onClick={() => fetchRazorpayDetails(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
          >
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const paymentStatusBadge = getStatusBadge(data.payment?.status);
  const refundStatusBadge = getStatusBadge(data.refundGatewayStatus);
  const refundCreditStatusBadge = getStatusBadge(data.refundCreditStatus);

  const RazorpayField = ({ label, value, copyable = false }) => (
    <div className="py-4 border-b border-gray-100 last:border-b-0 flex justify-between items-start">
      <span className="text-gray-600 text-sm font-medium">{label}</span>
      <div className="flex items-center gap-2 text-right">
        {typeof value === "string" && value.startsWith("rfnd_") ? (
          <code className="text-sm font-mono bg-gray-50 px-2 py-1 rounded border border-gray-200">
            {value}
          </code>
        ) : typeof value === "string" && value.startsWith("pay_") ? (
          <code className="text-sm font-mono bg-gray-50 px-2 py-1 rounded border border-gray-200">
            {value}
          </code>
        ) : (
          <span className="text-gray-900 text-sm font-medium">{value}</span>
        )}
        {copyable && value && (
          <button
            onClick={() => copyToClipboard(value)}
            className="p-1 hover:bg-gray-100 rounded"
            title="Copy"
          >
            <Copy size={14} className="text-gray-400" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Payment Section */}
      {data.payment && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <span className="text-blue-600">⚡</span> Razorpay Payment Details
            </h3>
            <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${paymentStatusBadge.className}`}>
              {paymentStatusBadge.label}
            </span>
          </div>
          <div className="px-6">
            {order && Number(order.walletAmount || 0) > 0 && (
              <div className="py-4 border-b border-gray-100 flex justify-between items-center bg-purple-50 -mx-6 px-6">
                <div className="flex flex-col">
                  <span className="text-purple-800 text-sm font-bold">Split Payment Order</span>
                  <span className="text-purple-600 text-xs">This order was partially paid via Wallet</span>
                </div>
                <div className="text-right">
                  <span className="text-gray-500 text-xs mr-2">Wallet Portion:</span>
                  <span className="text-purple-900 text-sm font-bold bg-white px-2 py-1 rounded shadow-sm">
                    ₹{Number(order.walletAmount).toFixed(2)}
                  </span>
                </div>
              </div>
            )}
            <RazorpayField label="Payment ID" value={data.payment.id} copyable />
            {data.payment.bank && (
              <RazorpayField label="Bank RRN" value={data.payment.bank} copyable />
            )}
            {data.razorpayOrderId && (
              <RazorpayField label="Razorpay Order ID" value={data.razorpayOrderId} copyable />
            )}
            <RazorpayField label="Payment method" value={`${data.payment.method || "—"}${data.payment.vpa ? `: ${data.payment.vpa}` : ""}`} />
            <RazorpayField label="Payment ID" value={data.payment.id} copyable />
            {data.payment.bank && (
              <RazorpayField label="Bank RRN" value={data.payment.bank} copyable />
            )}
            <RazorpayField label="Payment method" value={`${data.payment.method || "—"}${data.payment.vpa ? `: ${data.payment.vpa}` : ""}`} />
            <RazorpayField label="Amount" value={formatAmount(data.payment.amount)} />
            <RazorpayField label="Description" value={data.payment.description || "—"} />
            <RazorpayField label="Created At" value={formatDate(data.payment.created_at)} />
          </div>
        </div>
      )}

      {/* Refund Segments */}
      {data.refunds && data.refunds.length > 0 ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <h3 className="text-sm font-black text-slate-400 uppercase tracking-[0.2em]">
              Refund Segments ({data.refunds.length})
            </h3>
            <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-2 py-1 rounded border border-slate-100">
              Total Gateway Refunded: {formatAmount(data.refunds.reduce((s, r) => s + (Number(r.amount) || 0), 0))}
            </span>
          </div>

          {data.refunds.map((refund, idx) => {
            const statusBadge = getStatusBadge(refund.status);
            const isProcessed = String(refund.status || "").toLowerCase() === "processed" || String(data.refundCreditStatus || "").toLowerCase() === "credited";
            const isCredited = String(data.refundCreditStatus || "").toLowerCase() === "credited";

            return (
              <div key={refund.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden hover:shadow-md transition-shadow border-l-4 border-l-blue-500">
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs">
                      #{idx + 1}
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Refund ID</p>
                      <code className="text-sm font-mono font-bold text-slate-900">{refund.id}</code>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Amount</p>
                    <p className="text-lg font-black text-slate-900">{formatAmount(refund.amount)}</p>
                  </div>
                </div>

                <div className="p-6 grid md:grid-cols-2 gap-8">
                   {/* Left: Details */}
                   <div className="space-y-4">
                      <div className="flex justify-between items-center py-2 border-b border-slate-50">
                         <span className="text-xs font-bold text-slate-500 uppercase">Status</span>
                         <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${statusBadge.bg} ${statusBadge.text}`}>
                            {statusBadge.label}
                         </span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-slate-50">
                         <span className="text-xs font-bold text-slate-500 uppercase">Issued On</span>
                         <span className="text-xs font-medium text-slate-700">{formatDate(refund.created_at)}</span>
                      </div>
                      {refund.receipt && (
                        <div className="flex justify-between items-center py-2 border-b border-slate-50">
                           <span className="text-xs font-bold text-slate-500 uppercase">Bank RRN</span>
                           <code className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded">{refund.receipt}</code>
                        </div>
                      )}
                      
                      {/* Internal Notes - Filtered */}
                      {(() => {
                        const techKeys = ['attemptNumber', 'operationId', 'orderId', 'source', 'type'];
                        const filteredNotes = Object.entries(refund.notes || {})
                          .filter(([key]) => !techKeys.includes(key));
                        if (filteredNotes.length === 0) return null;
                        return (
                          <div className="mt-4">
                            <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Remarks</p>
                            {filteredNotes.map(([key, value]) => (
                              <div key={key} className="text-[10px] bg-amber-50 text-amber-800 p-2 rounded border border-amber-100">
                                 <span className="font-bold capitalize">{key}: </span> {String(value)}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                   </div>

                   {/* Right: Journey */}
                   <div className="bg-slate-50/50 rounded-xl p-4 border border-slate-100">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">Refund Journey</p>
                      <div className="space-y-6">
                        <div className="flex gap-4">
                          <div className="relative flex flex-col items-center">
                            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
                            <div className={`w-0.5 h-8 my-1 ${isProcessed ? "bg-emerald-300" : "bg-slate-200"}`}></div>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-800">Initiated</p>
                            <p className="text-[10px] text-slate-500 mt-1">Sent to gateway provider</p>
                          </div>
                        </div>

                        <div className="flex gap-4">
                          <div className="relative flex flex-col items-center">
                            <div className={`w-2.5 h-2.5 rounded-full ${isProcessed ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" : "bg-slate-200"}`}></div>
                            <div className={`w-0.5 h-8 my-1 ${isCredited ? "bg-emerald-300" : isProcessed ? "bg-slate-200" : "bg-transparent"}`}></div>
                          </div>
                          <div>
                            <p className={`text-xs font-bold ${isProcessed ? "text-slate-800" : "text-slate-400"}`}>Processed</p>
                            <p className="text-[10px] text-slate-500 mt-1">Amount released to bank</p>
                          </div>
                        </div>

                        <div className="flex gap-4">
                          <div className="flex flex-col items-center">
                            <div className={`w-2.5 h-2.5 rounded-full ${isCredited ? "bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" : "bg-slate-200"}`}></div>
                          </div>
                          <div>
                            <p className={`text-xs font-bold ${isCredited ? "text-blue-700" : "text-slate-400"}`}>Credited</p>
                            <p className="text-[10px] text-slate-500 mt-1">Reached customer account</p>
                          </div>
                        </div>
                      </div>
                   </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Single Refund Fallback (Should not happen with current data) */
        data.refundDetails && (
          <div className="bg-white rounded-lg border border-gray-200 p-6">
             <p className="text-sm text-gray-500">Processing refund details...</p>
          </div>
        )
      )}

      {/* No data message */}
      {!data.payment && !data.refunds?.length && (
        <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-gray-500">
          <p>No Razorpay payment or refund data found for this order.</p>
        </div>
      )}

      {/* Refresh button */}
      <div className="flex justify-end">
        <button
          onClick={() => fetchRazorpayDetails(true)}
          disabled={refreshing}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>
    </div>
  );
};

export default RazorpayRefundSection;
