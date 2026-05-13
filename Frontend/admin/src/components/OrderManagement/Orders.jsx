"use client";

import { Download, Loader2, X } from "lucide-react";
import React, { useCallback, useEffect, useState, useMemo } from "react";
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
  DISPATCHED: ["DELIVERED", "RETURNED", "CANCELLED"],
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

const Orders = () => {
  const {
    getallOrders,
    getShiprocketWalletBalance,
    updateOrderStatus,
    updateBulkOrderStatus: apiBulkUpdate,
    setActiveTab: setGlobalActiveTab,
    setSelectedOrderId,
    getOrderShippingEstimate,
    generateOrderAwb,
    cancelOrderItem,
  } = useContextApi();

  const [orders, setOrders] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [updatingId, setUpdatingId] = useState(null);
  const [expandedOrders, setExpandedOrders] = useState([]);
  const [showBulkModal, setShowBulkModal] = useState(false);

  const [walletData, setWalletData] = useState({
    balance: null,
    balanceLabel: "Unavailable",
    currency: "INR",
    isLowBalance: null,
    threshold: 100,
    message: "",
  });
  const [estimates, setEstimates] = useState({});
  const [walletLoading, setWalletLoading] = useState(false);
  const [, setSearchParams] = useSearchParams();

  const toggleOrderExpansion = (orderId) => {
    setExpandedOrders(prev => 
      prev.includes(orderId) ? prev.filter(id => id !== orderId) : [...prev, orderId]
    );
  };

  const handleViewOrder = (orderId) => {
    setSelectedOrderId(orderId);
    setGlobalActiveTab("Order Detail");
    setSearchParams({ tab: "Order Detail", id: orderId });
  };

  const handleGetEstimate = async (orderId) => {
    try {
      setUpdatingId(`estimate-${orderId}`);
      const data = await getOrderShippingEstimate(orderId);
      
      if (data?.selectedCourier) {
        const best = data.selectedCourier;
        const dims = data.payload ? `${data.payload.length}x${data.payload.breadth}x${data.payload.height}` : null;
        setEstimates(prev => ({ 
          ...prev, 
          [orderId]: best.rate,
          [orderId + '_dims']: dims 
        }));
      } else {
        toast.error("No shipping estimates available.");
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to fetch estimate");
    } finally {
      setUpdatingId(null);
    }
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getallOrders();
      let data = res?.data;
      if (!Array.isArray(data) && data?.data) data = data.data;
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error("Failed to load orders");
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [getallOrders]);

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
      setWalletData(prev => ({ ...prev, balanceLabel: "Unavailable" }));
    } finally {
      setWalletLoading(false);
    }
  }, [getShiprocketWalletBalance]);

  const refreshAllData = useCallback(async () => {
    setEstimates({}); // Clear cached estimates to force re-fetch
    await Promise.allSettled([fetchOrders(), fetchWalletBalance()]);
  }, [fetchOrders, fetchWalletBalance]);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  const handleCancelItem = async (orderId, productId) => {
    if (!window.confirm("Are you sure you want to cancel this item?")) return;
    setUpdatingId(`cancel-item-${orderId}-${productId}`);
    try {
      await cancelOrderItem(orderId, productId);
      toast.success("Item cancelled successfully");
      await fetchOrders();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to cancel item");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = async (orderId, newStatus) => {
    if (newStatus === "CANCELLED") {
      toast((t) => (
        <div className="bg-white rounded-3xl p-8 shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-gray-100 min-w-[450px] relative animate-in zoom-in duration-300">
          <button 
            onClick={async () => {
              toast.dismiss(t.id);
              await fetchOrders(); 
            }}
            className="absolute top-5 right-5 p-1.5 hover:bg-gray-100 rounded-full transition-colors text-gray-400"
          >
            <X size={20} />
          </button>
          
          <div className="mb-8">
            <h3 className="text-2xl font-bold text-slate-900">Cancel Order?</h3>
            <p className="text-base text-slate-500 mt-3 leading-relaxed">
              Are you sure you want to cancel this order? This action is permanent and cannot be reversed.
            </p>
          </div>

          <div className="flex gap-4">
            <button 
              onClick={async () => {
                toast.dismiss(t.id);
                await fetchOrders();
              }}
              className="flex-1 px-6 py-3.5 border border-slate-200 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all active:scale-95 text-sm"
            >
              NO
            </button>
            <button 
              onClick={async () => {
                toast.dismiss(t.id);
                await performStatusUpdate(orderId, newStatus);
              }}
              className="flex-1 px-6 py-3.5 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 shadow-xl shadow-red-100 transition-all active:scale-95 text-sm"
            >
              Yes, Cancel
            </button>
          </div>
        </div>
      ), { 
        duration: Infinity, 
        position: "top-center", 
        style: { 
          background: 'transparent', 
          boxShadow: 'none', 
          padding: 0,
          marginTop: '15vh' 
        } 
      });
      return;
    }

    await performStatusUpdate(orderId, newStatus);
  };

  const performStatusUpdate = async (orderId, newStatus) => {
    setUpdatingId(orderId);
    try {
      await updateOrderStatus(orderId, "status", newStatus);
      toast.success("Status updated successfully");
      await fetchOrders();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to update status");
      await fetchOrders(); // Reset UI on error
    } finally {
      setUpdatingId(null);
    }
  };

  const executeBulkStatusChange = async (status, specificOrders = null) => {
    const targets = specificOrders || selectedOrders;
    setLoading(true);
    setShowBulkModal(false);
    try {
      await apiBulkUpdate(targets, status);
      toast.success(`Updated ${targets.length} orders`);
      setSelectedOrders([]);
      await fetchOrders();
    } catch (error) {
      toast.error("Bulk update failed");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkConfirm = async () => {
    const targetOrders = selectedOrders.filter(id => ordersToRender.some(o => o._id === id));
    if (targetOrders.length === 0) return;
    await executeBulkStatusChange("CONFIRMED", targetOrders);
  };

  const handleBulkDispatch = async () => {
    const targetOrders = selectedOrders.filter(id => ordersToRender.some(o => o._id === id));
    if (targetOrders.length === 0) return;
    
    setLoading(true);
    let successCount = 0;
    let failCount = 0;

    const toastId = toast.loading(`Dispatching ${targetOrders.length} orders...`);

    for (const orderId of targetOrders) {
      try {
        await generateOrderAwb(orderId);
        successCount++;
      } catch (err) {
        failCount++;
        console.error(`Failed to dispatch order ${orderId}:`, err);
      }
    }

    await fetchOrders();
    setSelectedOrders([]);
    
    if (failCount === 0) {
      toast.success(`Successfully dispatched ${successCount} orders`, { id: toastId });
    } else {
      toast.error(`Dispatched ${successCount} orders, ${failCount} failed.`, { id: toastId });
    }
    setLoading(false);
  };

  const handleBulkCancel = async () => {
    const targetOrders = selectedOrders.filter(id => ordersToRender.some(o => o._id === id));
    if (targetOrders.length === 0) return;
    
    toast((t) => (
      <div className="bg-white rounded-3xl p-8 shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-gray-100 min-w-[450px] relative animate-in zoom-in duration-300">
        <button 
          onClick={() => toast.dismiss(t.id)}
          className="absolute top-5 right-5 p-1.5 hover:bg-gray-100 rounded-full transition-colors text-gray-400"
        >
          <X size={20} />
        </button>
        
        <div className="mb-8">
          <h3 className="text-2xl font-bold text-slate-900">Bulk Cancel Orders?</h3>
          <p className="text-base text-slate-500 mt-3 leading-relaxed">
            You are about to cancel <span className="font-black text-red-600">{targetOrders.length} orders</span>. This action is permanent and cannot be reversed.
          </p>
        </div>

        <div className="flex gap-4">
          <button 
            onClick={() => toast.dismiss(t.id)}
            className="flex-1 px-6 py-3.5 border border-slate-200 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all active:scale-95 text-sm"
          >
            NO
          </button>
          <button 
            onClick={async () => {
              toast.dismiss(t.id);
              await executeBulkStatusChange("CANCELLED", targetOrders);
            }}
            className="flex-1 px-6 py-3.5 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 shadow-xl shadow-red-100 transition-all active:scale-95 text-sm"
          >
            Yes, Cancel All
          </button>
        </div>
      </div>
    ), { 
      duration: Infinity, 
      position: "top-center", 
      style: { 
        background: 'transparent', 
        boxShadow: 'none', 
        padding: 0,
        marginTop: '15vh' 
      } 
    });
  };

  const ordersToRender = useMemo(() => orders.filter(order => {
    const status = normalizeStatus(order.status);
    if (activeTab === "all") return true;
    if (activeTab === "failed") return order.shiprocketBalanceWarning || order.shiprocketMessage?.toLowerCase().includes("error");
    if (activeTab === "refunds") return order.refundStatus && order.refundStatus !== 'none';
    return status === activeTab;
  }), [orders, activeTab]);

  const tabCounts = {
    all: orders.length,
    PLACED: orders.filter(o => normalizeStatus(o.status) === "PLACED").length,
    CONFIRMED: orders.filter(o => normalizeStatus(o.status) === "CONFIRMED").length,
    DISPATCHED: orders.filter(o => normalizeStatus(o.status) === "DISPATCHED").length,
    DELIVERED: orders.filter(o => normalizeStatus(o.status) === "DELIVERED").length,
    CANCELLED: orders.filter(o => normalizeStatus(o.status) === "CANCELLED").length,
    RETURNED: orders.filter(o => normalizeStatus(o.status) === "RETURNED").length,
    failed: orders.filter(o => o.shiprocketBalanceWarning || o.shiprocketMessage?.toLowerCase().includes("error")).length,
    refunds: orders.filter(o => o.refundStatus && o.refundStatus !== 'none').length,
  };

  useEffect(() => {
    if (orders.length > 0) {
      console.log("First Order Data Sample:", orders[0]);
    }
  }, [orders]);

  useEffect(() => {
    setSelectedOrders([]);
  }, [activeTab]);

  const stats = {
    total: tabCounts.all,
    processing: tabCounts.PLACED + tabCounts.CONFIRMED,
    shipped: tabCounts.DISPATCHED,
    revenue: (selectedOrders.length > 0 
      ? orders.filter(o => selectedOrders.includes(o._id)) 
      : ordersToRender
    ).reduce((sum, o) => {
      const val = Number(o.totalAmt || o.payableAmount || o.totalAmount || 0);
      return sum + (isNaN(val) ? 0 : val);
    }, 0),
    totalShipping: (selectedOrders.length > 0 
      ? orders.filter(o => selectedOrders.includes(o._id)) 
      : ordersToRender
    ).reduce((sum, o) => {
      const val = estimates[o._id];
      return sum + Number(val || 0);
    }, 0)
  };

  useEffect(() => {
    const fetchVisibleEstimates = async () => {
      const confirmedOrders = ordersToRender.filter(o => 
        normalizeStatus(o.status) === "CONFIRMED" && !estimates[o._id] && !o.shiprocketAwb
      );
      
      for (const order of confirmedOrders) {
        handleGetEstimate(order._id);
      }
    };
    
    if (activeTab === "CONFIRMED") {
      fetchVisibleEstimates();
    }
  }, [activeTab, ordersToRender, estimates, handleGetEstimate]);

  return (
    <div className="min-h-screen bg-[#fcfcfd] p-4 md:p-8 text-slate-900 max-w-[1600px] mx-auto">
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Order Management</h1>
          <p className="text-xs font-medium text-slate-400 mt-1">Efficiently track and manage your business logistics</p>
        </div>
        <button onClick={refreshAllData} disabled={loading || walletLoading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all active:scale-95 shadow-sm disabled:opacity-70">
          {loading || walletLoading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Refresh Dashboard
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
        {/* Unified Wallet & Stats */}
        <div className={`col-span-1 md:col-span-1 rounded-2xl border p-4 flex flex-col justify-between ${walletData.isLowBalance === true ? "border-red-100 bg-red-50/30" : "border-emerald-100 bg-emerald-50/30"}`}>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Wallet Balance</p>
            <h3 className={`text-xl font-black mt-1 ${walletData.isLowBalance ? "text-red-600" : "text-emerald-600"}`}>
              {walletLoading ? "..." : `${walletData.currency} ${walletData.balanceLabel}`}
            </h3>
          </div>
          <div className={`mt-2 inline-flex w-fit px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-tighter ${walletData.isLowBalance ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
            {walletData.isLowBalance ? "Low" : "Healthy"}
          </div>
        </div>

        <StatCard title={selectedOrders.length > 0 ? "Selection" : "Total Orders"} value={selectedOrders.length > 0 ? selectedOrders.length : stats.total} subValue="Active orders in view" />
        <StatCard title="Processing" value={stats.processing} subValue="Placed & Confirmed" />
        <StatCard title="Revenue" value={`₹${stats.revenue.toLocaleString()}`} subValue={selectedOrders.length > 0 ? "Selected Total" : "Total Gross"} />
        <StatCard title="Deductions" value={`₹${stats.totalShipping.toLocaleString()}`} subValue="Est. Shipping Cost" />
      </div>

      <div className="mb-6 overflow-x-auto pb-1 scrollbar-hide">
        <div className="flex min-w-max gap-1.5 p-1 bg-slate-100/50 rounded-xl w-fit">
          {TABS.map(({ key, label }) => (
            <button 
              key={key} 
              onClick={() => {
                setActiveTab(key);
                setSelectedOrders([]);
              }} 
              className={`rounded-lg px-4 py-1.5 text-[11px] font-bold transition-all ${activeTab === key ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
            >
              {label} <span className={`ml-1 opacity-50 ${activeTab === key ? "text-blue-400" : ""}`}>{tabCounts[key] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Removed old wallet/stats block */}

      {selectedOrders.length > 0 && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 p-4 shadow-sm animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white font-bold">
              {selectedOrders.filter(id => ordersToRender.some(o => o._id === id)).length}
            </div>
            <span className="font-semibold text-blue-900">Orders selected in this tab</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setSelectedOrders([])} className="rounded-lg px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-100">
              Clear Selection
            </button>
            {activeTab === "PLACED" && (
              <button 
                onClick={handleBulkConfirm} 
                className="rounded-lg bg-emerald-600 px-6 py-2 text-sm font-bold text-white shadow-lg shadow-emerald-200 hover:bg-emerald-700 active:scale-95 transition flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                Bulk Confirm
              </button>
            )}
            {activeTab === "CONFIRMED" && (
              <button 
                onClick={handleBulkDispatch} 
                className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-bold text-white shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                Bulk Dispatch
              </button>
            )}
            {activeTab !== "CANCELLED" && activeTab !== "DELIVERED" && activeTab !== "RETURNED" && (
              <button 
                onClick={handleBulkCancel} 
                className="rounded-lg bg-red-600 px-6 py-2 text-sm font-bold text-white shadow-lg shadow-red-200 hover:bg-red-700 active:scale-95 transition flex items-center gap-2"
              >
                <X size={16} />
                Bulk Cancel
              </button>
            )}
            <button onClick={() => setShowBulkModal(true)} className="rounded-lg bg-blue-600 px-6 py-2 text-sm font-bold text-white shadow-lg shadow-blue-200 hover:bg-blue-700 active:scale-95 transition">
              Bulk Status
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-separate border-spacing-0">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50/80 backdrop-blur-md text-[10px] font-black uppercase text-slate-400 border-b border-slate-100">
                <th className="p-3 w-10 text-center border-b border-slate-100">
                  <input 
                    type="checkbox" 
                    onChange={(e) => {
                      if (e.target.checked) {
                        const visibleIds = ordersToRender.map(o => o._id);
                        setSelectedOrders(visibleIds);
                      } else {
                        setSelectedOrders([]);
                      }
                    }} 
                    checked={ordersToRender.length > 0 && ordersToRender.every(o => selectedOrders.includes(o._id))}
                    className="rounded border-slate-300 text-blue-600 focus:ring-0" 
                  />
                </th>
                <th className="p-3 border-b border-slate-100 tracking-widest">Order Details</th>
                <th className="p-3 border-b border-slate-100 tracking-widest">Customer</th>
                <th className="p-3 border-b border-slate-100 tracking-widest">Financials</th>
                <th className="p-3 border-b border-slate-100 tracking-widest">Status</th>
                <th className="p-3 border-b border-slate-100 tracking-widest">Logistics</th>
                <th className="p-3 text-right border-b border-slate-100 tracking-widest">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 bg-white">
              {ordersToRender.length === 0 ? (
                <tr>
                  <td colSpan="7" className="p-12 text-center text-slate-400 font-medium italic">No orders found in this category</td>
                </tr>
              ) : (
                ordersToRender.map((order) => {
                  const isExpanded = expandedOrders.includes(order._id);
                  const items = order.items || order.cartItems || [];
                  const isCancelled = normalizeStatus(order.status) === "CANCELLED";
                  const validAwb = order.shiprocketAwb;
                  const shippingCharge = order.shiprocketChargeAmount;

                  return (
                    <React.Fragment key={order._id}>
                      <tr className={`group hover:bg-slate-50/50 transition-colors ${selectedOrders.includes(order._id) ? "bg-blue-50/20" : ""}`}>
                        <td className="p-3 text-center">
                          <input type="checkbox" checked={selectedOrders.includes(order._id)} onChange={() => setSelectedOrders(prev => prev.includes(order._id) ? prev.filter(id => id !== order._id) : [...prev, order._id])} className="rounded border-slate-200 text-blue-600 focus:ring-0" />
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-tighter">#{order._id.slice(-8).toUpperCase()}</span>
                            <span className="text-[9px] text-slate-400 mt-0.5">{formatDate(order.orderDate || order.createdAt)}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col">
                            <span className="text-[11px] font-bold text-slate-800">{order.user?.name || "Customer"}</span>
                            <span className="text-[9px] text-slate-400">{order.user?.phone}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col">
                            <span className="text-[12px] font-black text-slate-900">₹{(order.payableAmount || order.totalAmt || 0).toLocaleString()}</span>
                            <span className="text-[8px] font-bold text-slate-300 uppercase tracking-widest">{order.paymentMethod}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-tight ${
                            isCancelled ? "bg-red-50 text-red-600" : 
                            order.status === "DELIVERED" ? "bg-emerald-50 text-emerald-600" : 
                            "bg-blue-50 text-blue-600"
                          }`}>
                            {order.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] font-black text-slate-300 uppercase">Weight:</span>
                              <span className="text-[10px] font-black text-slate-600">{(order.totalWeight || 0).toFixed(2)}kg</span>
                            </div>
                            {shippingCharge > 0 ? (
                              <span className="text-emerald-600 font-black text-[10px]">₹{shippingCharge.toFixed(2)}</span>
                            ) : estimates[order._id] && (
                              <span className="text-blue-500 font-bold text-[9px]">Est: ₹{estimates[order._id]}</span>
                            )}
                            {validAwb && <div className="text-[8px] font-mono text-slate-300 tracking-tighter">AWB: {validAwb}</div>}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {!validAwb && (normalizeStatus(order.status) === "CONFIRMED") && (
                              <button 
                                onClick={async () => {
                                  setUpdatingId(`awb-${order._id}`);
                                  try { await generateOrderAwb(order._id); toast.success("AWB Generated"); await fetchOrders(); }
                                  catch (err) { toast.error(err?.response?.data?.message || "AWB failed"); }
                                  finally { setUpdatingId(null); }
                                }}
                                className="text-[9px] bg-blue-600 text-white px-2.5 py-1 rounded-lg font-black uppercase tracking-widest hover:bg-blue-700 shadow-sm transition active:scale-95"
                              >
                                Dispatch
                              </button>
                            )}
                            <button onClick={() => toggleOrderExpansion(order._id)} className="text-[9px] font-bold px-2 py-1 border border-slate-200 rounded-lg text-slate-500 hover:bg-slate-50 transition uppercase tracking-tighter">
                              {isExpanded ? "Hide" : `Items (${items.length})`}
                            </button>
                            <select 
                              value={order.status} 
                              onChange={(e) => handleStatusChange(order._id, e.target.value)}
                              className="text-[9px] font-bold border-slate-200 rounded-lg p-1 bg-white outline-none focus:ring-1 focus:ring-blue-100"
                            >
                              {STATUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                            <button onClick={() => handleViewOrder(order._id)} className="p-1 text-slate-300 hover:text-blue-600 transition-colors">
                              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-slate-50/30">
                          <td colSpan="7" className="p-0 border-b border-slate-100">
                            <div className="p-4 mx-3 my-2 rounded-2xl bg-white border border-slate-100 shadow-sm animate-in slide-in-from-top-2 duration-300">
                              <h4 className="text-[9px] font-black text-slate-300 uppercase tracking-[0.2em] mb-4">Line Items</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {items.map((item, idx) => {
                                  const isItemCancelled = item.isCancelled;
                                  return (
                                    <div key={idx} className={`flex items-center gap-3 p-2.5 rounded-xl border ${isItemCancelled ? "bg-red-50/30 border-red-100 opacity-60" : "bg-slate-50/50 border-slate-100"}`}>
                                      <div className={`h-10 w-10 rounded-lg flex items-center justify-center text-[10px] font-black uppercase tracking-tighter ${isItemCancelled ? "bg-red-100 text-red-500" : "bg-white text-slate-400 shadow-sm border border-slate-100"}`}>
                                        {isItemCancelled ? "CAN" : "ITEM"}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                          <p className={`text-[11px] font-bold truncate ${isItemCancelled ? "text-slate-400 line-through" : "text-slate-800"}`}>
                                            {item.productName || item.name}
                                          </p>
                                          {isItemCancelled && <span className="text-[8px] font-black text-red-600 bg-red-100 px-1 rounded uppercase tracking-tighter">Cancelled</span>}
                                        </div>
                                        <p className="text-[9px] text-slate-400 mt-0.5 font-medium">Qty: {item.quantity} • Weight: {item.weight || 0.1}kg • Price: ₹{item.price}</p>
                                      </div>
                                      <div className="text-right flex flex-col items-end gap-1">
                                        <p className={`text-[11px] font-black ${isItemCancelled ? "text-slate-300" : "text-blue-700"}`}>₹{(item.lineTotal || (item.price * item.quantity)).toLocaleString()}</p>
                                        {!isItemCancelled && !isCancelled && !validAwb && (
                                          <button 
                                            onClick={() => handleCancelItem(order._id, item.product?._id || item.product)}
                                            disabled={updatingId === `cancel-item-${order._id}-${item.product?._id || item.product}`}
                                            className="text-[9px] text-red-500 hover:text-red-700 font-bold uppercase tracking-tighter underline"
                                          >
                                            {updatingId === `cancel-item-${order._id}-${item.product?._id || item.product}` ? "..." : "Cancel Item"}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
          </table>
        </div>
      </div>

      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900">Bulk Status Update</h3>
                <button onClick={() => setShowBulkModal(false)} className="p-1 hover:bg-slate-100 rounded-lg transition">
                  <X size={20} className="text-slate-500" />
                </button>
              </div>
              <p className="text-sm text-slate-600 mb-6">
                Update <span className="font-bold text-blue-600">{selectedOrders.length} orders</span> to:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STATUS_OPTIONS.filter(opt => {
                  const target = normalizeStatus(opt);
                  const selectedOrderData = orders.filter(o => selectedOrders.includes(o._id));
                  
                  // For each selected order, check if 'target' is a valid next step
                  return selectedOrderData.every(order => {
                    const current = normalizeStatus(order.status);
                    if (current === target) return false;
                    return STATUS_TRANSITIONS[current]?.includes(target);
                  });
                }).map((opt) => (
                  <button key={opt} onClick={() => executeBulkStatusChange(opt)} className="px-4 py-3 border rounded-xl font-bold hover:bg-blue-50 hover:border-blue-200 text-slate-700 transition-all active:scale-95">
                    {opt}
                  </button>
                ))}
                {/* If no options are valid for all selected, show a small message */}
                {STATUS_OPTIONS.filter(opt => {
                  const target = normalizeStatus(opt);
                  const selectedOrderData = orders.filter(o => selectedOrders.includes(o._id));
                  return selectedOrderData.every(order => {
                    const current = normalizeStatus(order.status);
                    return current !== target && STATUS_TRANSITIONS[current]?.includes(target);
                  });
                }).length === 0 && (
                  <div className="col-span-2 py-4 text-center text-sm text-slate-500 italic">
                    No valid bulk transitions for this selection
                  </div>
                )}
              </div>
              <div className="mt-6">
                <button onClick={() => setShowBulkModal(false)} className="w-full px-4 py-2 text-slate-500 font-medium">Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard = ({ title, value, subValue }) => (
  <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-4 hover:shadow-md transition-all group">
    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 group-hover:text-blue-500 transition-colors">{title}</p>
    <h3 className="text-xl font-black text-slate-800">{value}</h3>
    {subValue && <p className="text-[10px] text-slate-400 mt-1 font-medium italic">{subValue}</p>}
  </div>
);

export default Orders;
