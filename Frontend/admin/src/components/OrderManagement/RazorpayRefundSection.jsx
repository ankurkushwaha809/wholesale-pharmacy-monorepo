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
            <RazorpayField label="Payer Account Type" value={data.payment.international ? "International" : "Bank Account"} />
            {data.payment.email && (
              <RazorpayField label="Customer Email" value={data.payment.email} />
            )}
            {data.payment.contact && (
              <RazorpayField label="Customer Phone" value={data.payment.contact} />
            )}
            <RazorpayField label="Online Amount (Razorpay)" value={formatAmount(data.payment.amount)} />
            <RazorpayField label="Fee" value={formatAmount(data.payment.fee)} />
            <RazorpayField label="Tax" value={formatAmount(data.payment.tax)} />
            <RazorpayField label="Description" value={data.payment.description || "—"} />
            <RazorpayField label="Created At" value={formatDate(data.payment.created_at)} />
          </div>
        </div>
      )}

      {/* Refund Section */}
      {data.refundDetails && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
              <span className="text-blue-600">⚡</span> Razorpay Refund Details
            </h3>
          </div>
          <div className="px-6">
            <RazorpayField 
              label="Refund ID(s)" 
              value={data.refunds && data.refunds.length > 0 
                ? data.refunds.map(r => r.id).join(", ") 
                : (data.refundDetails.id || "—")} 
              copyable 
            />
            {data.refundDetails.receipt && (
              <RazorpayField label="Reference ID / RRN" value={data.refundDetails.receipt} copyable />
            )}
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 my-4">
               <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-lg shadow-sm">
                     <FileText size={20} className="text-emerald-600" />
                  </div>
                  <div>
                     <p className="text-[10px] font-black text-emerald-800 uppercase">Reference IDs Found</p>
                     <p className="text-sm font-mono font-bold text-emerald-900">
                        {data.refunds && data.refunds.length > 0 
                          ? data.refunds.map(r => r.id).join(", ") 
                          : (data.refundDetails.id || "—")}
                     </p>
                  </div>
               </div>
            </div>
            <RazorpayField label="Amount" value={formatAmount(data.refundDetails.amount)} />
            <RazorpayField label="Currency" value={data.refundDetails.currency || "INR"} />
            <RazorpayField label="Refund speed" value={data.refundDetails.speed?.charAt(0).toUpperCase() + (data.refundDetails.speed?.slice(1) || "Normal")} />
            <RazorpayField label="Issued on" value={formatDate(data.refundDetails.created_at)} />
            <RazorpayField label="Gateway Status" value={refundStatusBadge.label} />
            {data.refundCreditStatus && (
              <RazorpayField label="Credit Status" value={refundCreditStatusBadge.label} />
            )}

            {/* Timeline */}
            <div className="py-4 border-b border-gray-100">
              <h4 className="text-sm font-medium text-gray-900 mb-4">Timeline</h4>
              <div className="space-y-4">
                {(() => {
                  const isProcessed = String(data.refundGatewayStatus || "").toLowerCase() === "processed" || String(data.refundCreditStatus || "").toLowerCase() === "credited";
                  const isCredited = String(data.refundCreditStatus || "").toLowerCase() === "credited";

                  return (
                    <>
                      {/* Step 1: Processing */}
                      <div className="flex gap-4">
                        <div className="relative flex flex-col items-center">
                          <div className="w-3 h-3 rounded-full bg-emerald-500 mt-0.5"></div>
                          <div className={`w-0.5 h-12 my-1 ${isProcessed ? "bg-emerald-200" : "bg-gray-200"}`}></div>
                        </div>
                        <div className="pb-6">
                          <p className="text-sm font-medium text-gray-900">Refund processing</p>
                          <p className="text-xs text-gray-500 mt-1">Gateway has received the refund request.</p>
                        </div>
                      </div>

                      {/* Step 2: Processed */}
                      <div className="flex gap-4">
                        <div className="relative flex flex-col items-center">
                          <div className={`w-3 h-3 rounded-full mt-0.5 ${isProcessed ? "bg-emerald-500" : "bg-gray-200 border-2 border-gray-300 bg-white"}`}></div>
                          <div className={`w-0.5 h-12 my-1 ${isCredited ? "bg-emerald-200" : isProcessed ? "bg-gray-200" : "bg-transparent"}`}></div>
                        </div>
                        <div className="pb-6">
                          <p className={`text-sm font-medium ${isProcessed ? "text-gray-900" : "text-gray-400"}`}>Refund processed</p>
                          <p className={`text-xs mt-1 ${isProcessed ? "text-gray-600" : "text-gray-400"}`}>
                            {isProcessed ? "Gateway has processed the refund. Sent to bank." : "Pending gateway processing."}
                          </p>
                        </div>
                      </div>

                      {/* Step 3: Credited */}
                      <div className="flex gap-4">
                        <div className="flex flex-col items-center">
                          <div className={`w-3 h-3 rounded-full mt-0.5 ${isCredited ? "bg-emerald-500" : "bg-gray-200 border-2 border-gray-300 bg-white"}`}></div>
                        </div>
                        <div>
                          <p className={`text-sm font-medium ${isCredited ? "text-emerald-700" : "text-gray-400"}`}>
                            {isCredited ? "Credited to Bank Account" : "Pending Bank Credit"}
                          </p>
                          <p className={`text-xs mt-1 ${isCredited ? "text-emerald-600 font-medium" : "text-gray-500"}`}>
                            {isCredited 
                              ? "Amount has been successfully credited to the customer's bank account." 
                              : isProcessed 
                                ? "Amount will be credited within 5-7 working days."
                                : "Awaiting processing."}
                          </p>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Notes */}
            {data.refundDetails.notes && Object.keys(data.refundDetails.notes).length > 0 && (
              <div className="py-4">
                <h4 className="text-sm font-medium text-gray-900 mb-3">Notes</h4>
                <div className="space-y-2">
                  {Object.entries(data.refundDetails.notes).map(([key, value]) => (
                    <div key={key} className="text-sm">
                      <span className="font-semibold text-gray-700">{key}: </span>
                      <span className="text-gray-600 break-all">{String(value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.refundDetails.failure_reason && (
              <div className="py-4 border-t border-gray-100">
                <div className="bg-red-50 border border-red-200 rounded p-3">
                  <p className="text-sm font-medium text-red-900">Failure Reason</p>
                  <p className="text-sm text-red-700 mt-1">{data.refundDetails.failure_reason}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* All Refunds Table */}
      {data.refunds && data.refunds.length > 0 && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden mt-6 shadow-sm">
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
            <h4 className="font-bold text-gray-900 text-sm uppercase tracking-wider">
              Gateway Refund History ({data.refunds.length})
            </h4>
            <span className="text-[10px] font-bold text-gray-400">Total Gateway Refunded: {formatAmount(data.refunds.reduce((s, r) => s + (Number(r.amount) || 0), 0))}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-gray-600 font-medium">Refund ID</th>
                  <th className="px-6 py-3 text-left text-gray-600 font-medium">Amount</th>
                  <th className="px-6 py-3 text-left text-gray-600 font-medium">Status</th>
                  <th className="px-6 py-3 text-left text-gray-600 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.refunds.map((refund) => {
                  const badge = getStatusBadge(refund.status);
                  return (
                    <tr key={refund.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <code className="text-xs font-mono bg-gray-50 px-2 py-1 rounded border border-gray-200">
                          {refund.id}
                        </code>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-900">{formatAmount(refund.amount)}</td>
                      <td className="px-6 py-4">
                        <span className={`inline-block px-3 py-1 rounded text-xs font-medium ${badge.bg} ${badge.text}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-600">{formatDate(refund.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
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
