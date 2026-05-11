"use client";

import { Download, Loader2, X } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { useContextApi } from "../../hooks/useContextApi";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";

const TABS = [
  { key: "all", label: "All Orders" },
  { key: "PLACED", label: "🆕 New Orders" },
  { key: "CONFIRMED", label: "📦 Ready to Ship" },
  { key: "DISPATCHED", label: "🚚 In Transit" },
  { key: "failed", label: "⚠️ Failed/Issues" },
  { key: "refunds", label: "💰 Refunds" },
  { key: "DELIVERED", label: "✅ Completed" },
  { key: "CANCELLED", label: "🚫 Cancelled" },
  { key: "RETURNED", label: "🔄 Returned (RTO)" },
];

const STATUS_OPTIONS = [
  "PLACED",
  "CONFIRMED",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
];

const STATUS_TRANSITIONS = {
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED", "CANCELLED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

const normalizeStatus = (status) => {
  const normalized = String(status || "").toUpperCase();
  if (normalized === "PENDING") return "PLACED";
  if (normalized === "REFUNDED") return "CANCELLED";
  return normalized;
};

const getAllowedStatusOptions = (currentStatus) => {
  const current = normalizeStatus(currentStatus);
  if (!STATUS_OPTIONS.includes(current)) return STATUS_OPTIONS;
  return [current, ...(STATUS_TRANSITIONS[current] || [])];
};

const formatDate = (d) => {
  if (!d) return "-";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "-";

  return dt.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const isValidAwbText = (value) => {
  const text = String(value || "").trim();
  if (!text) return false;
  if (text.length < 6 || text.length > 80) return false;
  if (/\s/.test(text)) return false;
  if (/https?:\/\//i.test(text)) return false;
  if (!/[0-9]/.test(text)) return false;
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return false;
  return true;
};

const extractLegacyShiprocketMessage = (order) => {
  const sources = [
    order?.shiprocketAwb,
    order?.shiprocketShipmentId,
    order?.shiprocketMessage,
  ];
  for (const source of sources) {
    const text = String(source || "").trim();
    if (!text) continue;
    if (
      /insufficient balance|minimum required balance|recharge|wallet|kyc|forbidden|unauthorized|permission|validation failed|missing state/i.test(
        text,
      )
    ) {
      return text;
    }
  }
  return "";
};

const Orders = () => {
  const {
    getallOrders,
    getShiprocketWalletBalance,
    updateOrderStatus,
    updateBulkOrderStatus: apiBulkUpdate,
    setActiveTab: setGlobalActiveTab,
    setSelectedOrderId,
    getOrderById,
    cancelOrderItem,
    getOrderShippingEstimate,
  } = useContextApi();
  const [orders, setOrders] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [updatingId, setUpdatingId] = useState(null);
  const [walletData, setWalletData] = useState({
    balance: null,
    balanceLabel: "Unavailable",
    currency: "INR",
    isLowBalance: null,
    threshold: 100,
    message: "",
  });
  const [walletLoading, setWalletLoading] = useState(false);
  const [, setSearchParams] = useSearchParams();
  const handleViewOrder = (orderId) => {
    console.log("Clicked Order ID:", orderId);
    setSelectedOrderId(orderId);
    setGlobalActiveTab("Order Detail");
    setSearchParams({ tab: "Order Detail", id: orderId });
  };

  const handleGetEstimate = async (orderId) => {
    try {
      setUpdatingId(`estimate-${orderId}`);
      const data = await getOrderShippingEstimate(orderId);
      
      if (data?.status === 200 && data?.data?.available_courier_companies?.length > 0) {
        const bestCourier = data.data.available_courier_companies[0];
        const rate = bestCourier.rate;
        const courier = bestCourier.courier_name;
        toast.success(`Estimated Shipping: ₹${rate} via ${courier}`, { duration: 6000, icon: '🚚' });
      } else {
        toast.error("No shipping estimates available for this address.");
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to fetch shipping estimate");
    } finally {
      setUpdatingId(null);
    }
  };

  const fetchOrderById = async (orderId) => {
    try {
      const response = await getOrderById(orderId);
      return response.data;
    } catch (error) {
      console.error("❌ Error fetching order by ID:", error);
      throw error;
    }
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getallOrders();
      // API returns array directly as response body; axios puts it in res.data
      let data = res?.data;
      if (!Array.isArray(data) && data?.data) data = data.data;
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("fetch orders error", err);
      toast.error(err?.response?.data?.message || "Failed to load orders");
      setOrders([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetch on mount only
  }, []);

  const fetchWalletBalance = useCallback(async () => {
    setWalletLoading(true);
    try {
      const data = await getShiprocketWalletBalance();
      setWalletData({
        balance: Number(data?.balance),
        balanceLabel: String(data?.balanceLabel || ""),
        currency: String(data?.currency || "INR").toUpperCase(),
        isLowBalance: Boolean(data?.isLowBalance),
        threshold: Number(data?.threshold || 100),
        message: String(data?.message || ""),
      });
    } catch (err) {
      const msg = String(
        err?.response?.data?.message ||
          "Unable to fetch Shiprocket wallet balance",
      );
      setWalletData({
        balance: null,
        balanceLabel: "Unavailable",
        currency: "INR",
        isLowBalance: null,
        threshold: 100,
        message: msg,
      });
    } finally {
      setWalletLoading(false);
    }
  }, [getShiprocketWalletBalance]);

  const refreshAllData = useCallback(async () => {
    await Promise.allSettled([fetchOrders(), fetchWalletBalance()]);
  }, [fetchOrders, fetchWalletBalance]);

  const [searchParams] = useSearchParams();
  
  const getItemId = (item) => {
    if (!item) return null;
    const rawId = item.product?._id || item.product || item.productId || item._id;
    if (!rawId) return null;
    
    if (typeof rawId === 'string' && rawId !== "[object Object]") return rawId;
    
    if (typeof rawId === 'object') {
      if (rawId._id) return String(rawId._id);
      const s = String(rawId);
      if (s !== "[object Object]") return s;
    }
    
    return String(rawId);
  };
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam) {
      // Find the tab key that matches the label or key
      const matchedTab = TABS.find(t => t.key === tabParam || t.label === tabParam);
      if (matchedTab) {
        setActiveTab(matchedTab.key);
      }
    }
    refreshAllData();
  }, [searchParams, refreshAllData]);

  // Clear selected orders when switching tabs to prevent state leakage
  useEffect(() => {
    setSelectedOrders([]);
  }, [activeTab]);

  // Auto-polling to keep data synchronized (User cancellations, etc.)
  useEffect(() => {
    const pollInterval = setInterval(() => {
      // Only poll if the tab is visible to save resources
      if (document.visibilityState === "visible") {
        console.log("[DASHBOARD_SYNC] Background refresh triggered...");
        refreshAllData();
      }
    }, 60000); // Every 60 seconds

    return () => clearInterval(pollInterval);
  }, [refreshAllData]);
  
  const getEffectiveItems = (order) => {
    // Backend routes map DB 'items' to 'cartItems' for the API response
    const rawItems = (order.cartItems && order.cartItems.length > 0) ? order.cartItems : (order.items || []);
    return rawItems.map(it => {
      const isCancelled = Boolean(it.isCancelled === true || String(it.status || "").toUpperCase() === "CANCELLED");
      return { ...it, isCancelled, _parentOrder: order };
    });
  };

  const filteredOrders = orders.filter((o) => {
    const s = (o.status || "").toUpperCase();
    const ps = (o.paymentStatus || "").toLowerCase();
    const rs = (o.refundStatus || "").toLowerCase();
    const items = getEffectiveItems(o);
    
    if (activeTab === "all") return true;

    if (activeTab === "CANCELLED") {
      return s === "CANCELLED" || items.some(i => i.isCancelled);
    }

    if (activeTab === "refunds") {
      const hasRefundPendingItems = items.some(i => ["processing", "pending"].includes(String(i.refundStatus || "").toLowerCase()));
      return ps === "refund_pending" || rs === "processing" || hasRefundPendingItems;
    }

    if (activeTab === "failed") {
      const hasBalanceIssue = /insufficient balance|minimum required balance|recharge|wallet/i.test(o.shiprocketBalanceWarning || o.shiprocketMessage || "");
      const hasPaymentIssue = ps === "unpaid" && (o.paymentMethod || "ONLINE") === "ONLINE" && s !== "PLACED";
      const hasRefundIssue = rs === "failed";
      const hasItemRefundIssue = items.some(i => String(i.refundStatus || "").toLowerCase() === "failed");
      return hasBalanceIssue || hasPaymentIssue || hasRefundIssue || hasItemRefundIssue;
    } 

    const targetTab = activeTab.toUpperCase();
    const hasMatchingActiveItem = items.some(i => {
      const itStatus = String(i.status || o.status || "PLACED").toUpperCase();
      const orderStatus = String(o.status || "PLACED").toUpperCase();
      return (itStatus === targetTab || orderStatus === targetTab) && !i.isCancelled;
    });

    return hasMatchingActiveItem;
  });

  const stats = {
    total: orders.length,
    processing: orders.filter((o) => ["PLACED", "CONFIRMED"].includes((o.status || "").toUpperCase())).length,
    shipped: orders.filter((o) => (o.status || "").toUpperCase() === "DISPATCHED").length,
    revenue: orders.reduce((sum, o) => sum + (o.totalAmt || 0), 0),
  };

  const getGranularTabCount = (tabKey) => {
    const target = tabKey.toUpperCase();
    return orders.filter((o) => {
      const s = (o.status || "").toUpperCase();
      const items = getEffectiveItems(o);
      
      if (tabKey === "CANCELLED") {
        return s === "CANCELLED" || items.some(i => i.isCancelled);
      }
      if (tabKey === "refunds") {
        const ps = (o.paymentStatus || "").toLowerCase();
        const rs = (o.refundStatus || "").toLowerCase();
        const hasRefundPendingItems = items.some(i => ["processing", "pending"].includes(String(i.refundStatus || "").toLowerCase()));
        return ps === "refund_pending" || rs === "processing" || hasRefundPendingItems;
      }
      if (tabKey === "failed") {
        const ps = (o.paymentStatus || "").toLowerCase();
        const rs = (o.refundStatus || "").toLowerCase();
        const hasBalanceIssue = /insufficient balance|minimum required balance|recharge|wallet/i.test(o.shiprocketBalanceWarning || o.shiprocketMessage || "");
        const hasPaymentIssue = ps === "unpaid" && (o.paymentMethod || "ONLINE") === "ONLINE" && s !== "PLACED";
        const hasRefundIssue = rs === "failed";
        const hasItemRefundIssue = items.some(i => String(i.refundStatus || "").toLowerCase() === "failed");
        return hasBalanceIssue || hasPaymentIssue || hasRefundIssue || hasItemRefundIssue;
      }

      // Default status match
      const hasMatchingActiveItem = items.some(i => {
        const itStatus = String(i.status || o.status || "PLACED").toUpperCase();
        const orderStatus = String(o.status || "PLACED").toUpperCase();
        return (itStatus === target || orderStatus === target) && !i.isCancelled;
      });
      return hasMatchingActiveItem;
    }).length;
  };

  const tabCounts = {
    all: orders.length,
    PLACED: getGranularTabCount("PLACED"),
    CONFIRMED: getGranularTabCount("CONFIRMED"),
    DISPATCHED: getGranularTabCount("DISPATCHED"),
    failed: getGranularTabCount("failed"),
    refunds: getGranularTabCount("refunds"),
    DELIVERED: getGranularTabCount("DELIVERED"),
    CANCELLED: getGranularTabCount("CANCELLED"),
    RETURNED: getGranularTabCount("RETURNED"),
  };

  const handleStatusChange = async (orderId, newStatus, currentStatus, itemId = null) => {
    const normalizedCurrent = normalizeStatus(currentStatus);
    const normalizedTarget = normalizeStatus(newStatus);

    // CRITICAL: If a specific item is being cancelled, use the granular endpoint
    if (normalizedTarget === "CANCELLED") {
      if (itemId && String(itemId) !== "[object Object]") {
        console.log(`[ACTION] Item-level cancellation for ${orderId}, item:`, itemId);
        setUpdatingId(`${orderId}-${itemId}`);
        try {
          const result = await cancelOrderItem(orderId, itemId);
          toast.success(result?.message || "Item cancelled and refund initiated");
          await fetchOrders();
          return; // EXIT EARLY to avoid order-level update
        } catch (error) {
          toast.error(error?.response?.data?.message || "Failed to cancel item");
          return; // EXIT EARLY
        } finally {
          setUpdatingId(null);
        }
      }
      // If no itemId is provided, it's an order-level cancellation. Fall through to order-level update.
    }

    // Default: Order-level status update
    const allowedTargets = getAllowedStatusOptions(normalizedCurrent);
    if (!allowedTargets.includes(normalizedTarget)) {
      toast.error(
        `Invalid status transition: ${normalizedCurrent} -> ${normalizedTarget}`,
      );
      return;
    }

    setUpdatingId(orderId);
    try {
      // PROMPT FOR CANCELLATION WARNING IF DISPATCHED
      if (normalizedTarget === "CANCELLED") {
        const order = orders.find((o) => o._id === orderId);
        const isDispatched = normalizeStatus(order?.status) === "DISPATCHED";
        const hasAwb = Boolean(String(order?.shiprocketAwb || "").trim());
        const charge = Number(order?.shiprocketChargeAmount || order?.shiprocketCourierRate || 0);

        if (isDispatched || hasAwb) {
          const confirmed = window.confirm(
            `⚠️ ATTENTION: This order is already DISPATCHED or has an AWB.\n\n` +
            `If you cancel this order, a cancellation request will be sent to Shiprocket to recover the logistics charges (Rs. ${charge.toFixed(2)}).\n\n` +
            `Do you want to proceed with cancellation?`
          );
          if (!confirmed) return;
        } else {
          if (!window.confirm("Are you sure you want to cancel this order?")) return;
        }
      }

      const result = await updateOrderStatus(
        orderId,
        "status",
        normalizedTarget,
      );
      if (Array.isArray(result?.warnings) && result.warnings.length > 0) {
        result.warnings.forEach((w) => toast(w));
      } else if (result?.awbMessage) {
        toast(result.awbMessage);
      } else if (result?.awbError) {
        toast.error(result?.awbError?.message || "AWB generation failed");
      } else {
        toast.success("Status updated");
      }
      await fetchOrders();
    } catch (error) {
      const errorData = error?.response?.data;
      const isStaleData = errorData?.code === "INVALID_TRANSITION" || String(errorData?.message || "").toLowerCase().includes("invalid status transition");
      
      if (isStaleData) {
        toast.error("Order state has changed. Syncing latest data...");
        // Automatically refresh to show the true state (e.g., user cancelled it)
        refreshAllData();
      } else {
        toast.error(errorData?.message || "Failed to update status");
      }
    } finally {
      setUpdatingId(null);
    }
  };

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkTargetStatus, setBulkTargetStatus] = useState("CONFIRMED");

  const getAvailableBulkStatuses = () => {
    if (selectedOrders.length === 0) return STATUS_OPTIONS;

    const selectedOrderObjects = orders.filter((o) => selectedOrders.includes(o._id));
    if (selectedOrderObjects.length === 0) return STATUS_OPTIONS;

    let commonAllowed = null;

    selectedOrderObjects.forEach((order) => {
      const currentStatus = normalizeStatus(order.status);
      const allowedNext = STATUS_TRANSITIONS[currentStatus] || [];
      
      const optionsForThisOrder = [...allowedNext];
      if (currentStatus !== "CANCELLED" && currentStatus !== "RETURNED" && currentStatus !== "DELIVERED") {
        optionsForThisOrder.push(currentStatus);
      }

      if (commonAllowed === null) {
        commonAllowed = optionsForThisOrder;
      } else {
        commonAllowed = commonAllowed.filter((status) => optionsForThisOrder.includes(status));
      }
    });

    return commonAllowed && commonAllowed.length > 0 ? commonAllowed : ["CANCELLED"];
  };

  const availableStatuses = getAvailableBulkStatuses();

  const handleBulkStatusChange = async () => {
    if (selectedOrders.length === 0) return;
    
    if (availableStatuses.length > 0) {
      setBulkTargetStatus(availableStatuses[0]);
    }
    
    setShowBulkModal(true);
  };

  const executeBulkStatusChange = async (overrideStatus = null) => {
    const target = overrideStatus || bulkTargetStatus;
    if (!target) return;
    const normalizedTarget = normalizeStatus(target);
    
    if (!STATUS_OPTIONS.includes(normalizedTarget)) {
      toast.error(`Invalid status: ${normalizedTarget}`);
      return;
    }

    setShowBulkModal(false);
    
    // PROMPT FOR BULK CANCELLATION WARNING
    if (normalizedTarget === "CANCELLED") {
      const selectedOrderObjs = orders.filter((o) => selectedOrders.includes(o._id));
      const dispatchedOrders = selectedOrderObjs.filter(o => 
        normalizeStatus(o.status) === "DISPATCHED" || Boolean(String(o.shiprocketAwb || "").trim())
      );
      
      if (dispatchedOrders.length > 0) {
        const totalDeduction = dispatchedOrders.reduce((acc, o) => acc + Number(o.shiprocketChargeAmount || o.shiprocketCourierRate || 0), 0);
        const confirmed = window.confirm(
          `⚠️ BULK CANCELLATION WARNING\n\n` +
          `${dispatchedOrders.length} of the ${selectedOrders.length} selected orders have already been DISPATCHED.\n\n` +
          `Cancellation requests will be sent to Shiprocket to recover the logistics charges (Rs. ${totalDeduction.toFixed(2)}).\n\n` +
          `Do you want to proceed?`
        );
        if (!confirmed) return;
      } else {
        if (!window.confirm(`Are you sure you want to cancel ${selectedOrders.length} orders?`)) return;
      }
    }

    setLoading(true);
    try {
      const result = await apiBulkUpdate(selectedOrders, normalizedTarget);
      
      const successCount = result?.results?.success?.length || 0;
      const failedCount = result?.results?.failed?.length || 0;
      
      if (successCount > 0) {
        toast.success(`Updated ${successCount} orders to ${normalizedTarget}`);
        setSelectedOrders([]);
        await fetchOrders();
      }
      
      if (failedCount > 0) {
        const firstError = result?.results?.failed?.[0];
        const reason = firstError?.reason || "Check console for details";
        toast.error(`${failedCount} orders failed: ${reason}`, { duration: 5000 });
        console.error("Bulk update failures:", result.results.failed);
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Bulk update failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Order Management</h1>
          <p className="text-gray-500">
            Track and manage all orders with complete details
          </p>
        </div>

        <button
          onClick={refreshAllData}
          disabled={loading || walletLoading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-100 disabled:opacity-70 md:w-auto"
        >
          {loading || walletLoading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          Refresh
        </button>
      </div>

      <div className="mb-6 overflow-x-auto pb-1">
        <div className="flex min-w-max gap-2">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                activeTab === key
                  ? "bg-blue-600 text-white"
                  : "border bg-white text-gray-700 hover:bg-gray-100"
              }`}
            >
              {label} ({tabCounts[key] ?? 0})
            </button>
          ))}
        </div>
      </div>

      <div
        className={`mb-6 rounded-xl border p-5 ${
          walletData.isLowBalance === true
            ? "border-red-200 bg-linear-to-r from-red-50 via-white to-red-50"
            : "border-emerald-200 bg-linear-to-r from-emerald-50 via-white to-cyan-50"
        }`}
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-gray-500">
              Shiprocket Wallet
            </p>
            <h3 className="mt-1 text-2xl font-extrabold text-gray-900">
              {walletLoading
                ? "Loading..."
                : walletData.balanceLabel
                  ? walletData.balanceLabel === "Unavailable"
                    ? walletData.balanceLabel
                    : `${walletData.currency} ${walletData.balanceLabel}`
                  : walletData.balance == null
                    ? "Unavailable"
                    : `${walletData.currency} ${Number(walletData.balance).toFixed(2)}`}
            </h3>
          </div>
          <div className="text-sm">
            {walletData.isLowBalance === true ? (
              <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 font-semibold text-red-700">
                Low Balance (Below {walletData.threshold})
              </span>
            ) : walletData.isLowBalance === false ? (
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-700">
                Healthy Balance
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">
                Status Unknown
              </span>
            )}
            <p className="mt-2 text-xs text-gray-600">
              {walletData.message || "Realtime wallet balance from Shiprocket."}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Orders" value={stats.total} />
        <StatCard title="Processing" value={stats.processing} />
        <StatCard title="Shipped" value={stats.shipped} />
        <StatCard
          title="Total Revenue"
          value={`₹${stats.revenue.toFixed(0)}`}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow relative">
        {/* Bulk Actions Toolbar */}
        {selectedOrders.length > 0 && (
          <div className="bg-blue-600 text-white p-3 flex items-center justify-between animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-4">
              <span className="text-sm font-bold">{selectedOrders.length} orders selected</span>
              <button 
                onClick={() => setSelectedOrders([])}
                className="text-xs bg-white/20 hover:bg-white/30 px-2 py-1 rounded transition"
              >
                Clear Selection
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={handleBulkStatusChange}
                className="bg-white text-blue-600 text-xs font-bold px-4 py-1.5 rounded-lg hover:bg-blue-50 transition"
              >
                Bulk Update Status
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-350 text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="p-3 text-left w-10">
                   <input 
                    type="checkbox" 
                    className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    checked={selectedOrders.length === filteredOrders.length && filteredOrders.length > 0}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedOrders(filteredOrders.map(o => o._id));
                      } else {
                        setSelectedOrders([]);
                      }
                    }}
                   />
                </th>
                <th className="p-3 text-left">Order ID</th>
                <th className="p-3 text-left">Retailer</th>
                <th className="p-3 text-left">Items</th>
                <th className="p-3 text-left">Amount</th>
                <th className="p-3 text-left">Payment</th>
                <th className="p-3 text-left">Payment Status</th>
                <th className="p-3 text-left">Order Date</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Shipment / AWB</th>
                <th className="p-3 text-left">Message</th>
                <th className="p-3 text-left">Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="12" className="text-center py-10">
                    <Loader2 className="animate-spin mx-auto h-8 w-8 text-blue-500" />
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="12" className="text-center py-10 text-gray-500">
                    No orders found
                  </td>
                </tr>
              ) : (
                filteredOrders.flatMap((order) => {
                  const items = getEffectiveItems(order);
                  
                  // SECONDARY FILTER: Only show items that match the current tab's context
                  if (activeTab === "all") return items;
                  
                  return items.filter(it => {
                    const itemRefundFailed = String(it.refundStatus || "").toUpperCase() === "FAILED";
                    const itemRefundPending = ["PROCESSING", "PENDING"].includes(String(it.refundStatus || "").toUpperCase());
                    
                    if (activeTab === "CANCELLED") return it.isCancelled;
                    if (activeTab === "refunds") return itemRefundPending;
                    if (activeTab === "failed") {
                      const ps = (order.paymentStatus || "").toLowerCase();
                      const rs = (order.refundStatus || "").toLowerCase();
                      const hasBalanceIssue = /insufficient balance|minimum required balance|recharge|wallet/i.test(order.shiprocketBalanceWarning || order.shiprocketMessage || "");
                      const hasPaymentIssue = ps === "unpaid" && (order.paymentMethod || "ONLINE") === "ONLINE" && (order.status || "").toUpperCase() !== "PLACED";
                      return hasBalanceIssue || hasPaymentIssue || rs === "failed" || itemRefundFailed;
                    }
                    
                    // For status tabs (PLACED, CONFIRMED, etc.)
                    const targetTab = activeTab.toUpperCase();
                    const itStatus = String(it.status || order.status || "PLACED").toUpperCase();
                    const orderStatus = String(order.status || "PLACED").toUpperCase();
                    return (itStatus === targetTab || orderStatus === targetTab) && !it.isCancelled;
                  });
                }).map((item, flatIdx) => {
                  const order = item._parentOrder;
                  const isSelected = selectedOrders.includes(order._id);
                  const userName =
                    order.user?.name ||
                    order.user?.phone ||
                    (typeof order.user === "string" ? order.user : "-");
                  const isCancelled = item.isCancelled || String(item.status || "").toUpperCase() === "CANCELLED";
                  const itemStatus = String(item.status || (isCancelled ? "CANCELLED" : order.status) || "PLACED").toUpperCase();
                  
                  const status = (order.status || "PLACED").toUpperCase();
                  const isUpdating = updatingId === order._id;
                  
                  // Financials for this specific item
                  const unitPrice = Number(item.price || item.unitPrice || 0);
                  const quantity = Number(item.quantity || 0);
                  const itemTotal = Number(item.lineTotal || (unitPrice * quantity) || 0);
                  const shiprocketCharge = Number(
                    order.shiprocketChargeAmount || 0,
                  );
                  const shiprocketCurrency = String(
                    order.shiprocketChargeCurrency || "INR",
                  ).toUpperCase();
                  const shiprocketCourierRate = Number(
                    order.shiprocketCourierRate,
                  );
                  const shiprocketCourierRating = Number(
                    order.shiprocketCourierRating,
                  );
                  const shiprocketChargeableWeight = Number(
                    order.shiprocketChargeableWeight,
                  );
                  const shiprocketEstimatedDeliveryDays = Number(
                    order.shiprocketEstimatedDeliveryDays,
                  );
                  const shiprocketBalanceBefore = Number(
                    order.shiprocketBalanceBefore,
                  );
                  const shiprocketBalanceAfter = Number(
                    order.shiprocketBalanceAfter,
                  );
                  const derivedBalanceAfter =
                    Number.isFinite(shiprocketBalanceBefore) &&
                    !Number.isFinite(shiprocketBalanceAfter) &&
                    shiprocketCharge > 0
                      ? Math.max(
                          0,
                          Math.round(
                            (shiprocketBalanceBefore - shiprocketCharge) * 100,
                          ) / 100,
                        )
                      : shiprocketBalanceAfter;
                  const balanceDeduction =
                    Number.isFinite(shiprocketBalanceBefore) &&
                    Number.isFinite(derivedBalanceAfter) &&
                    shiprocketBalanceBefore > derivedBalanceAfter
                      ? Math.round(
                          (shiprocketBalanceBefore - derivedBalanceAfter) * 100,
                        ) / 100
                      : 0;
                  const deductionText =
                    balanceDeduction > 0
                      ? `Deduction = Previous Balance - Current Balance: ${shiprocketCurrency} ${shiprocketBalanceBefore.toFixed(2)} - ${shiprocketCurrency} ${Number(derivedBalanceAfter).toFixed(2)} = ${shiprocketCurrency} ${balanceDeduction.toFixed(2)}`
                      : shiprocketCharge > 0
                        ? `Deducted Amount: ${shiprocketCurrency} ${shiprocketCharge.toFixed(2)}`
                        : status === "DISPATCHED"
                          ? `Deducted Amount: ${shiprocketCurrency} 0.00`
                          : "";
                  const chargeText = deductionText;
                  const validAwb = isValidAwbText(order.shiprocketAwb)
                    ? String(order.shiprocketAwb).trim()
                    : "";
                  const shipmentId = String(order.shiprocketShipmentId || "")
                    .split(",")[0]
                    .trim();
                  const legacyShiprocketMessage =
                    extractLegacyShiprocketMessage(order);
                  const statusOptions = getAllowedStatusOptions(status);
                  const courierSummary = order.shiprocketCourierName
                    ? `${order.shiprocketCourierName}${Number.isFinite(shiprocketEstimatedDeliveryDays) ? ` · EDD ${shiprocketEstimatedDeliveryDays}d` : ""}`
                    : "";
 
                  let messageContent = "-";
                  let messageClass = "text-gray-600";
 
                  if (order.shiprocketBalanceWarning) {
                    messageContent = chargeText
                      ? `${order.shiprocketBalanceWarning} (${chargeText})`
                      : order.shiprocketBalanceWarning;
                    messageClass = "text-red-700";
                  } else if (legacyShiprocketMessage) {
                    messageContent = chargeText
                      ? `${legacyShiprocketMessage} (${chargeText})`
                      : legacyShiprocketMessage;
                    messageClass = "text-red-700";
                  } else if (status === "DISPATCHED" && chargeText) {
                    messageContent = chargeText;
                    messageClass = "text-emerald-700";
                  } else if (order.shiprocketMessage) {
                    messageContent = chargeText
                      ? `${order.shiprocketMessage} (${chargeText})`
                      : order.shiprocketMessage;
                    messageClass = "text-amber-700";
                  }
 
                  return (
                    <tr
                      key={`${order._id}-${item.productId || item._id}-${flatIdx}`}
                      className={`border-t border-gray-100 align-top transition-colors ${isSelected ? 'bg-blue-50/50' : 'hover:bg-gray-50'} ${isCancelled ? 'bg-red-50/10' : ''}`}
                    >
                      <td className="p-3">
                        <input 
                          type="checkbox" 
                          className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          checked={isSelected}
                          onChange={() => {
                            setSelectedOrders(prev => 
                              prev.includes(order._id) 
                                ? prev.filter(id => id !== order._id) 
                                : [...prev, order._id]
                            );
                          }}
                        />
                      </td>
                      <td className="p-3">
                        <span className="font-mono text-xs text-gray-600">
                          {String(order._id).slice(-8)}
                        </span>
                      </td>
                      <td className="p-3">{userName}</td>
                      <td className="p-3">
                        <div className="flex flex-col max-w-[220px]">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-bold truncate ${isCancelled ? "line-through text-red-600" : "text-gray-900"}`} title={item.productName || item.name}>
                              {item.productName || item.name || "Medicine"}
                            </span>
                            <span className="text-xs font-black text-gray-400">
                              x{quantity}
                            </span>
                          </div>
                          {isCancelled && (
                            <div className="mt-1">
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full border bg-red-600 text-white border-red-600">
                                CANCELLED
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-col font-medium">
                           <span className={isCancelled ? "line-through text-gray-400" : "text-blue-700 font-bold"}>
                             ₹{itemTotal.toFixed(2)}
                           </span>
                           <span className="text-[10px] text-gray-400">Order: ₹{order.payableAmount || 0}</span>
                        </div>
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
                        {(() => {
                           const ps = String(order.paymentStatus || "unpaid").toLowerCase();
                           
                           // If item is not cancelled, show original payment status (usually Paid)
                           if (!isCancelled) {
                             // Even if order status is 'refunded' (partial), this specific item is still PAID
                             if (ps === "paid" || ps === "refund_pending" || ps === "refunded") {
                               return <span className="px-2 py-1 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-100">PAID</span>;
                             }
                             return <span className="px-2 py-1 rounded-full text-[10px] font-bold border bg-gray-50 text-gray-700 border-gray-100">{ps.toUpperCase()}</span>;
                           }

                           // If item IS cancelled, show its specific refund status
                           const itemRefundStatus = String((item.refundStatus && item.refundStatus !== 'none') ? item.refundStatus : (ps === "refund_pending" ? "pending" : "none")).toLowerCase();
                           
                           if (itemRefundStatus === "completed" || ps === "refunded") {
                             return <span className="px-2 py-1 rounded-full text-[10px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-100">REFUNDED</span>;
                           } else if (itemRefundStatus !== "none") {
                             return <span className="px-2 py-1 rounded-full text-[10px] font-bold border bg-amber-50 text-amber-700 border-amber-100">REFUND PENDING</span>;
                           }
                           
                           return <span className="px-2 py-1 rounded-full text-[10px] font-bold border bg-red-50 text-red-700 border-red-100">CANCELLED</span>;
                        })()}
                      </td>
                      <td className="p-3 text-gray-600">
                        {formatDate(order.orderDate || order.createdAt)}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            itemStatus === "DELIVERED"
                              ? "bg-green-100 text-green-800"
                              : itemStatus === "CANCELLED"
                                ? "bg-red-100 text-red-800"
                                : itemStatus === "DISPATCHED"
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {itemStatus}
                        </span>
                      </td>
                      <td className="p-3 text-xs text-gray-600 font-mono">
                        {shipmentId ? (
                          <span title={`AWB: ${validAwb || "—"}`}>
                            ID: {shipmentId}
                            {validAwb ? ` · AWB: ${validAwb}` : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                        {courierSummary ? (
                          <div className="mt-1 text-[11px] font-sans text-gray-500">
                            {courierSummary}
                            {Number.isFinite(shiprocketCourierRate)
                              ? ` · ₹${shiprocketCourierRate.toFixed(2)}`
                              : ""}
                            {Number.isFinite(shiprocketCourierRating)
                              ? ` · Rating ${shiprocketCourierRating.toFixed(1)}`
                              : ""}
                            {Number.isFinite(shiprocketChargeableWeight)
                              ? ` · ${shiprocketChargeableWeight.toFixed(2)} kg`
                              : ""}
                          </div>
                        ) : null}
                      </td>
                      <td className="max-w-[320px] p-3 text-xs">
                        <p
                          className={`${messageClass} line-clamp-3`}
                          title={messageContent}
                        >
                          {messageContent}
                        </p>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => handleViewOrder(order._id)}
                            className="text-blue-600 text-xs hover:text-blue-800 font-medium px-2 py-1 hover:bg-blue-50 rounded transition"
                          >
                            View
                          </button>
                          {!isCancelled && !validAwb && (
                            <button
                              onClick={() => handleGetEstimate(order._id)}
                              disabled={updatingId === `estimate-${order._id}`}
                              className="text-emerald-600 text-xs hover:text-emerald-800 font-medium px-2 py-1 hover:bg-emerald-50 rounded transition disabled:opacity-50"
                            >
                              {updatingId === `estimate-${order._id}` ? "..." : "Estimate"}
                            </button>
                          )}
                          {!isCancelled && (
                            <select
                            value={status}
                             onChange={(e) => {
                              const idToPass = getItemId(item);
                              handleStatusChange(
                                order._id,
                                e.target.value,
                                itemStatus,
                                idToPass
                              );
                            }}
                            disabled={isUpdating || updatingId === `${order._id}-${getItemId(item)}`}
                            className="text-xs border rounded px-2 py-1 bg-white disabled:opacity-60"
                          >
                            {statusOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                            </select>
                          )}
                          {isUpdating && (
                            <Loader2
                              size={14}
                              className="inline ml-1 animate-spin text-blue-500"
                            />
                          )}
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

      {/* Bulk Status Update Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900">Bulk Status Update</h3>
                <button 
                  onClick={() => setShowBulkModal(false)}
                  className="p-1 hover:bg-slate-100 rounded-lg transition"
                >
                  <X size={20} className="text-slate-500" />
                </button>
              </div>
              
              <p className="text-sm text-slate-600 mb-6">
                You are about to update <span className="font-bold text-blue-600">{selectedOrders.length} orders</span>. 
                Please select the target status below:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableStatuses.map((opt) => {
                  let bgColor = "bg-slate-100 text-slate-700 hover:bg-slate-200";
                  let icon = "📦";
                  
                  if (opt === "CONFIRMED") { bgColor = "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100"; icon = "✅"; }
                  if (opt === "DISPATCHED") { bgColor = "bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-100"; icon = "🚚"; }
                  if (opt === "CANCELLED") { bgColor = "bg-red-50 text-red-700 border-red-100 hover:bg-red-100"; icon = "🚫"; }
                  if (opt === "DELIVERED") { bgColor = "bg-teal-50 text-teal-700 border-teal-100 hover:bg-teal-100"; icon = "🏁"; }
                  if (opt === "RETURNED") { bgColor = "bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-100"; icon = "🔄"; }

                  return (
                    <button
                      key={opt}
                      onClick={() => {
                        setBulkTargetStatus(opt);
                        // Using a small timeout to allow state to settle if needed, 
                        // but actually we can just pass the opt directly to a modified function
                        setTimeout(() => executeBulkStatusChange(opt), 50);
                      }}
                      className={`flex items-center justify-center gap-3 px-4 py-3 border rounded-xl font-bold transition-all transform hover:scale-[1.02] active:scale-[0.98] ${bgColor}`}
                    >
                      <span className="text-xl">{icon}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6">
                <button
                  onClick={() => setShowBulkModal(false)}
                  className="w-full px-4 py-2 text-slate-500 font-medium hover:text-slate-700 transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard = ({ title, value }) => (
  <div className="bg-white rounded-xl shadow p-5">
    <p className="text-sm text-gray-500 mb-1">{title}</p>
    <h3 className="text-2xl font-bold text-gray-900">{value}</h3>
  </div>
);

export default Orders;
