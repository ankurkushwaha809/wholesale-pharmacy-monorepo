"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCcw } from "lucide-react";
import toast from "react-hot-toast";
import { useContextApi } from "../../hooks/useContextApi";

const formatDate = (d) => {
  if (!d) return "-";
  const dt = new Date(d);
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const isWalletCredited = (order) =>
  Boolean(order?.walletRefunded) ||
  (String(order?.refundId || "").startsWith("WALLET-") &&
    String(order?.refundCreditStatus || "").toLowerCase() === "credited");

const paymentStatusLabel = (order) => {
  const status = String(order?.paymentStatus || "unpaid").toLowerCase();
  if (status === "refund_pending") {
    if (isWalletCredited(order)) return "Wallet Credited";
    return "Refund Pending";
  }
  if (status === "refunded") return "Refunded";
  if (status === "paid") return "Paid";
  return "Unpaid";
};

const paymentStatusClass = (order) => {
  const status = String(order?.paymentStatus || "unpaid").toLowerCase();
  if (status === "refund_pending") {
    if (isWalletCredited(order)) return "bg-green-100 text-green-800";
    return "bg-orange-100 text-orange-800";
  }
  if (status === "refunded") return "bg-green-100 text-green-800";
  if (status === "paid") return "bg-blue-100 text-blue-800";
  return "bg-gray-100 text-gray-700";
};

const isSplitOrder = (order) =>
  Number(order?.walletAmount || 0) > 0 && Number(order?.razorpayAmount || 0) > 0;

const getRefundStatusMeta = (order) => {
  const refundStatus = String(order?.refundStatus || "none").toLowerCase();
  const gatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();
  const creditStatus = String(order?.refundCreditStatus || "none").toLowerCase();
  if (refundStatus === "failed") return { label: "Failed", className: "bg-red-100 text-red-800" };
  if (isWalletCredited(order)) return { label: "Wallet Credited", className: "bg-emerald-100 text-emerald-800" };
  if (creditStatus === "credited" || refundStatus === "completed") return { label: "Refund Successful", className: "bg-emerald-100 text-emerald-800" };
  if (gatewayStatus === "processed") return { label: "Processed", className: "bg-blue-100 text-blue-800" };
  if (creditStatus === "pending_credit") return { label: "Pending Credit", className: "bg-amber-100 text-amber-800" };
  if (refundStatus === "processing") return { label: "Processing", className: "bg-sky-100 text-sky-800" };
  if (refundStatus === "pending") return { label: "Pending", className: "bg-amber-100 text-amber-800" };
  return { label: "None", className: "bg-gray-100 text-gray-700" };
};

/** Returns JSX badge(s) for Payment Status column */
const PaymentStatusBadge = ({ order }) => {
  const ps = String(order?.paymentStatus || "unpaid").toLowerCase();
  const walletCredited = isWalletCredited(order);
  const isSplit = isSplitOrder(order);
  const creditStatus = String(order?.refundCreditStatus || "none").toLowerCase();
  const gatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();

  if (isSplit && (ps === "refund_pending" || ps === "refunded")) {
    const walletBadge = walletCredited
      ? <span className="block px-2 py-0.5 rounded text-xs bg-purple-100 text-purple-800">💜 Wallet ✓</span>
      : <span className="block px-2 py-0.5 rounded text-xs bg-purple-50 text-purple-600">💜 Wallet Pending</span>;

    let bankLabel, bankCls;
    if (creditStatus === "credited" || ps === "refunded") {
      bankLabel = "🏦 Bank Credited ✓"; bankCls = "bg-emerald-100 text-emerald-800";
    } else if (creditStatus === "pending_credit" || gatewayStatus === "processed") {
      bankLabel = "🏦 Bank Pending"; bankCls = "bg-amber-100 text-amber-800";
    } else {
      bankLabel = "🏦 Processing"; bankCls = "bg-blue-100 text-blue-700";
    }

    return (
      <div className="flex flex-col gap-1">
        {walletBadge}
        <span className={`block px-2 py-0.5 rounded text-xs ${bankCls}`}>{bankLabel}</span>
      </div>
    );
  }

  // Standard single badge
  let label, cls;
  if (ps === "refund_pending") {
    if (walletCredited && !isSplit) { label = "Wallet Credited"; cls = "bg-green-100 text-green-800"; }
    else { label = "Refund Pending"; cls = "bg-orange-100 text-orange-800"; }
  } else if (ps === "refunded") {
    label = "Refunded"; cls = "bg-green-100 text-green-800";
  } else if (ps === "paid") {
    label = "Paid"; cls = "bg-blue-100 text-blue-800";
  } else {
    label = "Unpaid"; cls = "bg-gray-100 text-gray-700";
  }
  return <span className={`px-2 py-0.5 rounded text-xs ${cls}`}>{label}</span>;
};

/** Returns JSX badge(s) for Refund Status column */
const RefundStatusBadge = ({ order }) => {
  const isSplit = isSplitOrder(order);
  const refundStatus = String(order?.refundStatus || "none").toLowerCase();
  const gatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();
  const creditStatus = String(order?.refundCreditStatus || "none").toLowerCase();
  const walletCredited = isWalletCredited(order);

  if (refundStatus === "failed") {
    return <span className="px-2 py-0.5 rounded text-xs bg-red-100 text-red-800">Failed</span>;
  }

  if (isSplit) {
    const walletBadge = walletCredited
      ? <span className="block px-2 py-0.5 rounded text-xs bg-purple-100 text-purple-800">💜 Wallet Refunded ✓</span>
      : <span className="block px-2 py-0.5 rounded text-xs bg-purple-50 text-purple-600">💜 Wallet Pending</span>;

    let bankLabel, bankCls;
    if (creditStatus === "credited") {
      bankLabel = "🏦 Bank Credited ✓"; bankCls = "bg-emerald-100 text-emerald-800";
    } else if (creditStatus === "pending_credit" || gatewayStatus === "processed") {
      bankLabel = "🏦 Bank Pending (5-7d)"; bankCls = "bg-amber-100 text-amber-800";
    } else if (["processing", "pending"].includes(refundStatus)) {
      bankLabel = "🏦 Processing"; bankCls = "bg-blue-100 text-blue-700";
    } else {
      bankLabel = "🏦 Not Initiated"; bankCls = "bg-gray-100 text-gray-600";
    }

    return (
      <div className="flex flex-col gap-1">
        {walletBadge}
        <span className={`block px-2 py-0.5 rounded text-xs ${bankCls}`}>{bankLabel}</span>
      </div>
    );
  }

  // Single-path refund (wallet-only or online-only)
  const info = getRefundStatusMeta(order);
  return <span className={`px-2 py-0.5 rounded text-xs ${info.className}`}>{info.label}</span>;
};

const CancelledOrders = () => {
  const {
    getallOrders,
    processOrderRefund,
    retryShiprocketCancel,
    setSelectedOrderId,
    setActiveTab,
  } = useContextApi();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingRefundId, setProcessingRefundId] = useState(null);
  const [retryingShiprocketId, setRetryingShiprocketId] = useState(null);

  const stats = {
    total: orders.length,
    refundPending: orders.filter(
      (o) => String(o?.paymentStatus || "").toLowerCase() === "refund_pending",
    ).length,
    refunded: orders.filter(
      (o) => String(o?.paymentStatus || "").toLowerCase() === "refunded",
    ).length,
    refundAmount: orders.reduce(
      (sum, o) => sum + Number(o?.refundAmount || o?.refundGatewayAmount || 0),
      0,
    ),
  };

  const fetchCancelledOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getallOrders();
      const data = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];
      const cancelled = data.filter(
        (o) => String(o?.status || "").toUpperCase() === "CANCELLED",
      );
      setOrders(cancelled);
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Failed to load cancelled orders",
      );
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [getallOrders]);

  useEffect(() => {
    fetchCancelledOrders();
  }, [fetchCancelledOrders]);

  const handleViewOrder = (orderId) => {
    setSelectedOrderId(orderId);
    setActiveTab("Order Detail");
  };

  const handleRefund = async (order) => {
    const paymentStatus = String(order.paymentStatus || "unpaid").toLowerCase();
    if (!["refund_pending", "paid"].includes(paymentStatus)) return;

    setProcessingRefundId(order._id);
    try {
      const res = await processOrderRefund(order._id);
      toast.success(res?.message || "Refund processed successfully");
      setOrders((prev) =>
        prev.map((entry) => {
          if (String(entry?._id) !== String(order?._id)) return entry;
          return {
            ...entry,
            paymentStatus: res?.paymentStatus || entry.paymentStatus,
            refundStatus: res?.refundStatus || entry.refundStatus,
            refundAmount: Number(res?.refundAmount ?? entry.refundAmount ?? 0),
            refundId: res?.refundId || entry.refundId,
            refundTime: res?.refundTime || entry.refundTime,
            refundRequestedAt:
              res?.refundRequestedAt || entry.refundRequestedAt,
            refundGatewayStatus:
              res?.refundGatewayStatus || entry.refundGatewayStatus,
            refundGatewayAmount: Number(
              res?.refundGatewayAmount ?? entry.refundGatewayAmount ?? 0,
            ),
            refundCreditStatus:
              res?.refundCreditStatus || entry.refundCreditStatus,
            refundCreditedAt: res?.refundCreditedAt || entry.refundCreditedAt,
            refundEstimatedCompletionDate:
              res?.refundEstimatedCompletionDate ||
              entry.refundEstimatedCompletionDate,
            refundFailureReason:
              res?.refundFailureReason || entry.refundFailureReason,
          };
        }),
      );
      await fetchCancelledOrders();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to process refund");
    } finally {
      setProcessingRefundId(null);
    }
  };

  const handleRetryShiprocket = async (orderId) => {
    setRetryingShiprocketId(orderId);
    try {
      const res = await retryShiprocketCancel(orderId);
      toast(res?.message || "Shiprocket cancellation retried");
      await fetchCancelledOrders();
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "Failed to retry Shiprocket cancellation",
      );
    } finally {
      setRetryingShiprocketId(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Cancelled Orders</h1>
          <p className="text-gray-500">
            Manual refund management for cancelled paid orders
          </p>
        </div>
        <button
          type="button"
          onClick={fetchCancelledOrders}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border rounded-lg text-sm hover:bg-gray-100 disabled:opacity-70"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <RefreshCcw size={16} />
          )}
          Refresh
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Cancelled Orders" value={stats.total} />
        <StatCard title="Refund Pending" value={stats.refundPending} />
        <StatCard title="Refunded" value={stats.refunded} />
        <StatCard
          title="Refund Amount"
          value={`₹${stats.refundAmount.toFixed(2)}`}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow">
        <div className="overflow-x-auto">
          <table className="w-full min-w-375 text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="p-3 text-left">Order ID</th>
                <th className="p-3 text-left">Retailer</th>
                <th className="p-3 text-left">Amount</th>
                <th className="p-3 text-left">Payment Method</th>
                <th className="p-3 text-left">Payment Status</th>
                <th className="p-3 text-left">Refund Status</th>
                <th className="p-3 text-left">Refund ID</th>
                <th className="p-3 text-left">Refund Time</th>
                <th className="p-3 text-left">Razorpay Tracking</th>
                <th className="p-3 text-left">Shiprocket Cancel</th>
                <th className="p-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="11" className="text-center py-10">
                    <Loader2 className="animate-spin mx-auto h-8 w-8 text-blue-500" />
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan="11" className="text-center py-10 text-gray-500">
                    No cancelled orders found
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isRefunding = processingRefundId === order._id;
                  const isRetrying = retryingShiprocketId === order._id;
                  const paymentStatus = String(
                    order.paymentStatus || "unpaid",
                  ).toLowerCase();
                  const canRefund = ["refund_pending", "paid"].includes(
                    paymentStatus,
                  );
                  const shiprocketCancelStatus = String(
                    order.shiprocketCancelStatus || "not_required",
                  ).toLowerCase();
                  const statusInfo = getRefundStatusMeta(order);

                  return (
                    <tr
                      key={order._id}
                      className="border-t border-gray-100 align-top hover:bg-gray-50"
                    >
                      <td className="p-3 font-mono text-xs text-gray-600">
                        {String(order._id).slice(-8)}
                      </td>
                      <td className="max-w-55 p-3">
                        <span
                          className="line-clamp-2"
                          title={order.user?.name || order.user?.phone || "-"}
                        >
                          {order.user?.name || order.user?.phone || "-"}
                        </span>
                      </td>
                      <td className="p-3 font-medium">
                        ₹{order.totalAmt ?? 0}
                      </td>
                      <td className="p-3">
                        {Number(order.walletAmount || 0) > 0 && Number(order.razorpayAmount || 0) > 0 ? (
                          <span className="px-2 py-0.5 rounded text-xs bg-indigo-100 text-indigo-800">
                            Wallet + UPI
                          </span>
                        ) : Number(order.walletAmount || 0) > 0 && Number(order.razorpayAmount || 0) === 0 ? (
                          <span className="px-2 py-0.5 rounded text-xs bg-purple-100 text-purple-800">
                            Wallet
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded text-xs ${
                              (order.paymentMethod || "ONLINE") === "ONLINE"
                                ? "bg-green-100 text-green-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {order.paymentMethod || "ONLINE"}
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <PaymentStatusBadge order={order} />
                      </td>
                      <td className="p-3">
                        <RefundStatusBadge order={order} />
                      </td>
                      <td
                        className="max-w-55 p-3 text-xs font-mono text-gray-700"
                        title={order.refundId || "-"}
                      >
                        {order.refundId || "-"}
                      </td>
                      <td className="p-3 text-gray-600">
                        {formatDate(
                          order.refundCreditedAt ||
                            order.refundTime ||
                            order.refundGatewayUpdatedAt,
                        )}
                      </td>
                      <td className="p-3 text-xs text-gray-600">
                        {isSplitOrder(order) ? (
                          <div className="space-y-2">
                            {/* Wallet row */}
                            <div className="border-b border-gray-100 pb-2">
                              <div className="font-semibold text-purple-800 mb-0.5">💜 Wallet</div>
                              <div>Amount: ₹{Number(order.walletAmount || 0).toFixed(2)}</div>
                              <div className={`mt-0.5 font-medium ${order.walletRefunded ? 'text-emerald-700' : 'text-blue-600'}`}>
                                {order.walletRefunded ? 'Credited ✓' : 'Pending'}
                              </div>
                            </div>
                            {/* Bank row */}
                            <div>
                              <div className="font-semibold text-teal-800 mb-0.5">🏦 Bank (UPI)</div>
                              <div>Amount: ₹{Number(order.razorpayAmount || 0).toFixed(2)}</div>
                              <div className="font-medium mt-0.5">
                                {String(
                                  order.refundCreditStatus === "credited"
                                    ? "Credited ✓"
                                    : order.refundGatewayStatus === "processed"
                                      ? "Processed (Pending Credit)"
                                      : order.refundGatewayStatus || order.refundStatus || "Pending",
                                )}
                              </div>
                              {order.refundRequestedAt && (
                                <div>Requested: {formatDate(order.refundRequestedAt)}</div>
                              )}
                              {order.refundCreditedAt && (
                                <div className="text-emerald-700">Credited: {formatDate(order.refundCreditedAt)}</div>
                              )}
                              {order.refundEstimatedCompletionDate && order.refundCreditStatus !== "credited" && (
                                <div>ETA: {formatDate(order.refundEstimatedCompletionDate)}</div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="font-medium text-gray-900">
                              {String(
                                order.refundCreditStatus === "credited"
                                  ? "CREDITED"
                                  : order.refundGatewayStatus ||
                                      order.refundStatus ||
                                      "none",
                              ).toUpperCase()}
                            </div>
                            <div>
                              Amount: ₹
                              {Number(
                                order.refundGatewayAmount ||
                                  order.refundAmount ||
                                  0,
                              ).toFixed(2)}
                            </div>
                            {order.refundRequestedAt ? (
                              <div>Requested: {formatDate(order.refundRequestedAt)}</div>
                            ) : null}
                            {order.refundCreditedAt ? (
                              <div>Credited: {formatDate(order.refundCreditedAt)}</div>
                            ) : null}
                            {order.refundEstimatedCompletionDate ? (
                              <div>ETA: {formatDate(order.refundEstimatedCompletionDate)}</div>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-xs">
                        {shiprocketCancelStatus === "failed" ? (
                          <div className="space-y-1">
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800">
                              Failed
                            </span>
                            {order.shiprocketCancelError ? (
                              <div
                                className="text-red-700 max-w-55 truncate"
                                title={order.shiprocketCancelError}
                              >
                                {order.shiprocketCancelError}
                              </div>
                            ) : null}
                          </div>
                        ) : shiprocketCancelStatus === "success" ? (
                          <span className="px-2 py-0.5 rounded bg-green-100 text-green-800">
                            Cancelled
                          </span>
                        ) : shiprocketCancelStatus === "pending" ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                            Pending
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                            Not required
                          </span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleViewOrder(order._id)}
                            className="text-blue-600 text-xs hover:text-blue-800 font-medium px-2 py-1 hover:bg-blue-50 rounded transition"
                          >
                            View
                          </button>
                          {/* Refund button removed as refund is now automatic on cancel */}
                          {shiprocketCancelStatus === "failed" ? (
                            <button
                              type="button"
                              onClick={() => handleRetryShiprocket(order._id)}
                              disabled={isRetrying}
                              className="text-xs px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-60"
                            >
                              {isRetrying
                                ? "Retrying..."
                                : "Retry Shipment Cancel"}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ title, value }) => (
  <div className="rounded-xl bg-white p-5 shadow">
    <p className="mb-1 text-sm text-gray-500">{title}</p>
    <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
  </div>
);

export default CancelledOrders;
