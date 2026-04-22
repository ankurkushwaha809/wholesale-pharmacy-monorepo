"use client";

import React, { useState, useEffect } from "react";
import { RefreshCw, AlertCircle, Check, Clock, XCircle } from "lucide-react";
import toast from "react-hot-toast";
import axios from "axios";

const RazorpayRefundSection = ({ orderId, baseURL }) => {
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
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatAmount = (amount) => {
    return `₹${Number(amount || 0).toFixed(2)}`;
  };

  const getStatusBadge = (status) => {
    switch (String(status || "").toLowerCase()) {
      case "captured":
      case "processed":
      case "completed":
        return {
          bg: "bg-green-100",
          text: "text-green-800",
          icon: <Check size={16} />,
          label: "Completed",
        };
      case "pending":
      case "created":
      case "processing":
        return {
          bg: "bg-blue-100",
          text: "text-blue-800",
          icon: <Clock size={16} />,
          label: "Processing",
        };
      case "failed":
        return {
          bg: "bg-red-100",
          text: "text-red-800",
          icon: <XCircle size={16} />,
          label: "Failed",
        };
      default:
        return {
          bg: "bg-gray-100",
          text: "text-gray-800",
          icon: <AlertCircle size={16} />,
          label: String(status || "Unknown"),
        };
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Razorpay Payment & Refund Details</h3>
        <div className="flex items-center gap-2 text-gray-500">
          <RefreshCw size={16} className="animate-spin" />
          Loading Razorpay details...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Razorpay Payment & Refund Details</h3>
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 mb-3">
          <div className="flex items-start gap-2">
            <AlertCircle size={16} className="text-red-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          </div>
        </div>
        <button
          onClick={() => fetchRazorpayDetails(true)}
          disabled={refreshing}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const paymentStatusBadge = getStatusBadge(data.payment?.status);
  const refundStatusBadge = getStatusBadge(data.refundGatewayStatus);

  return (
    <div className="bg-white rounded-xl shadow p-5">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Razorpay Payment & Refund Details</h3>
        <button
          onClick={() => fetchRazorpayDetails(true)}
          disabled={refreshing}
          className="p-1.5 rounded-md hover:bg-gray-100 disabled:opacity-60"
          title="Refresh"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
        </button>
      </div>

      {/* Payment IDs */}
      <div className="mb-4 p-3 bg-gray-50 rounded-lg text-sm">
        <p className="text-gray-600 mb-2">
          <span className="font-medium">Razorpay Payment ID:</span>{" "}
          <code className="bg-white px-2 py-1 rounded border border-gray-200 font-mono text-xs">
            {data.razorpayPaymentId || "—"}
          </code>
        </p>
        {data.razorpayRefundId && (
          <p className="text-gray-600 mb-2">
            <span className="font-medium">Razorpay Refund ID:</span>{" "}
            <code className="bg-white px-2 py-1 rounded border border-gray-200 font-mono text-xs">
              {data.razorpayRefundId}
            </code>
          </p>
        )}
      </div>

      {/* Payment Details Section */}
      {data.payment && (
        <div className="mb-4 border rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b">
            <h4 className="font-medium text-gray-900 flex items-center gap-2">
              <span>Payment Details</span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${paymentStatusBadge.bg} ${paymentStatusBadge.text}`}>
                {paymentStatusBadge.icon}
                {paymentStatusBadge.label}
              </span>
            </h4>
          </div>
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Amount</span>
              <span className="font-medium">{formatAmount(data.payment.amount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Status</span>
              <span className="font-medium uppercase">{data.payment.status}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Method</span>
              <span className="font-medium">{data.payment.method || "—"}</span>
            </div>
            {data.payment.bank && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Bank</span>
                <span className="font-medium">{data.payment.bank}</span>
              </div>
            )}
            {data.payment.wallet && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Wallet</span>
                <span className="font-medium">{data.payment.wallet}</span>
              </div>
            )}
            {data.payment.vpa && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">VPA</span>
                <span className="font-medium">{data.payment.vpa}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Fee</span>
              <span className="font-medium">{formatAmount(data.payment.fee)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Tax</span>
              <span className="font-medium">{formatAmount(data.payment.tax)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Amount Refunded</span>
              <span className="font-medium">{formatAmount(data.payment.amount_refunded)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Created At</span>
              <span className="font-medium text-xs">{formatDate(data.payment.created_at)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Refund Details Section */}
      {data.refundDetails && (
        <div className="mb-4 border rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b">
            <h4 className="font-medium text-gray-900 flex items-center gap-2">
              <span>Refund Details</span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${refundStatusBadge.bg} ${refundStatusBadge.text}`}>
                {refundStatusBadge.icon}
                {refundStatusBadge.label}
              </span>
            </h4>
          </div>
          <div className="p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Refund ID</span>
              <code className="bg-gray-100 px-2 py-1 rounded font-mono text-xs">{data.refundDetails.id}</code>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Amount</span>
              <span className="font-medium">{formatAmount(data.refundDetails.amount)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Status</span>
              <span className="font-medium uppercase">{data.refundDetails.status}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Speed</span>
              <span className="font-medium capitalize">{data.refundDetails.speed || "normal"}</span>
            </div>
            {data.refundDetails.failure_reason && (
              <div className="flex justify-between text-sm">
                <span className="text-red-600">Failure Reason</span>
                <span className="font-medium text-red-600">{data.refundDetails.failure_reason}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Created At</span>
              <span className="font-medium text-xs">{formatDate(data.refundDetails.created_at)}</span>
            </div>
            {data.refundDetails.batched_at && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Batched At</span>
                <span className="font-medium text-xs">{formatDate(data.refundDetails.batched_at)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* All Refunds List */}
      {data.refunds && data.refunds.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <div className="bg-gray-50 px-4 py-2 border-b">
            <h4 className="font-medium text-gray-900">
              All Refunds ({data.refunds.length})
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">Refund ID</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">Amount</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">Status</th>
                  <th className="px-4 py-2 text-left text-gray-600 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {data.refunds.map((refund) => {
                  const badge = getStatusBadge(refund.status);
                  return (
                    <tr key={refund.id} className="border-b hover:bg-gray-50">
                      <td className="px-4 py-2">
                        <code className="bg-gray-100 px-2 py-1 rounded font-mono text-xs">
                          {refund.id}
                        </code>
                      </td>
                      <td className="px-4 py-2 font-medium">{formatAmount(refund.amount)}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${badge.bg} ${badge.text}`}
                        >
                          {badge.icon}
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs">{formatDate(refund.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!data.payment && !data.refunds?.length && (
        <div className="text-center py-4 text-gray-500">
          <p>No Razorpay payment or refund data found for this order.</p>
        </div>
      )}
    </div>
  );
};

export default RazorpayRefundSection;
