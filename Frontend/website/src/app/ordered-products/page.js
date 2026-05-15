'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight, Clock, ExternalLink, FileImage, FileText, Info, MapPin, Package, PackageSearch, RefreshCw, RotateCcw, ShoppingBag, Truck, X, Eye, Wallet, ClipboardList, Home, CreditCard, ShieldCheck } from 'lucide-react';
import { useAppContext } from '@/context/context';
import * as api from '@/api';
import { toast } from 'react-hot-toast';
import { downloadOrderInvoicePdf } from '@/utils/invoice';
import {
    flattenOrderedProducts,
    formatOrderNumber,
    getOrderProgressLabel,
    getOrderStatusClasses,
    getOrderStatusMeta,
    normalizeOrderStatus,
} from '@/utils/orders';

const formatMoney = (value) =>
    `₹${Number(value || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatIndianDate = (value) => {
    if (!value) return '';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return value;
    
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = dt.getFullYear();
    
    const time = dt.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    }).toUpperCase();

    return `${day}/${month}/${year} | ${time}`;
};


export default function OrderedProductsPage() {
    const { token, user, authLoading, getProductImageUrl } = useAppContext();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize] = useState(50);
    const [total, setTotal] = useState(0);
    const [cache, setCache] = useState({});
    const [trackingOrderId, setTrackingOrderId] = useState(null);
    const [trackingData, setTrackingData] = useState(null);
    const [trackingLoading, setTrackingLoading] = useState(false);
    const [cancelling, setCancelling] = useState(null);
    const [activeFilter, setActiveFilter] = useState('ALL');
    const [confirmModal, setConfirmModal] = useState({ show: false, title: '', message: '', onConfirm: null, loading: false });
    const CACHE_DURATION = 5 * 60 * 1000;

    const getCacheKey = useCallback((pageNum) => `page_${pageNum}`, []);

    const loadOrders = useCallback((pageNum = 1) => {
        if (!token) {
            setOrders([]);
            setLoading(false);
            setTotal(0);
            return;
        }

        const cacheKey = getCacheKey(pageNum);
        const cachedData = cache[cacheKey];
        const now = Date.now();

        if (cachedData && (now - cachedData.timestamp) < CACHE_DURATION) {
            setOrders(cachedData.orders);
            setTotal(cachedData.total);
            setLoading(false);
            setError('');
            return;
        }

        setLoading(true);
        setError('');

        api
            .getMyOrders({ limit: pageSize, skip: (pageNum - 1) * pageSize })
            .then((data) => {
                let ordersArr = [];
                let totalCount = 0;

                if (Array.isArray(data)) {
                    ordersArr = data;
                    totalCount = data.length;
                } else if (data && Array.isArray(data.orders)) {
                    ordersArr = data.orders;
                    totalCount = Number(data.total) || 0;
                }

                setOrders(ordersArr);
                setTotal(totalCount);

                setCache((prevCache) => ({
                    ...prevCache,
                    [cacheKey]: {
                        orders: ordersArr,
                        total: totalCount,
                        timestamp: now,
                    },
                }));
            })
            .catch(() => {
                setError('Unable to load ordered products right now.');
                setOrders([]);
                setTotal(0);
            })
            .finally(() => setLoading(false));
    }, [token, pageSize, cache, getCacheKey]);

    useEffect(() => {
        loadOrders(page);
    }, [loadOrders, page]);

    const filteredOrders = useMemo(() => {
        if (activeFilter === 'ALL') return orders;
        return orders.filter(order => {
            const status = normalizeOrderStatus(order.status);
            if (activeFilter === 'ACTIVE') return ['PLACED', 'CONFIRMED', 'DISPATCHED'].includes(status);
            if (activeFilter === 'DELIVERED') return status === 'DELIVERED';
            if (activeFilter === 'CANCELLED') return status === 'CANCELLED';
            return true;
        });
    }, [orders, activeFilter]);

    const handleDownloadInvoice = useCallback((order) => {
        downloadOrderInvoicePdf(order, { buyer: user });
    }, [user]);

    const openTracking = useCallback((orderId) => {
        setTrackingOrderId(orderId);
        setTrackingLoading(true);
        api.getOrderTracking(orderId)
            .then(setTrackingData)
            .catch(() => setTrackingData(null))
            .finally(() => setTrackingLoading(false));
    }, []);

    const handleRefresh = useCallback(() => {
        setCache({});
        loadOrders(page);
    }, [page, loadOrders]);

    const handleCancelOrder = useCallback(async (order) => {
        const orderId = order._id;
        
        setCancelling(orderId);
        try {
            const preview = await api.cancelOrderPreview(orderId);
            
            let title = "Cancel Entire Order?";
            let msg = "Are you sure you want to cancel this entire order? This action cannot be undone.";
            
            if (!preview.canCancelFree) {
                title = "⚠️ Logistics Penalty Warning";
                msg = `${preview.message}. Since the parcel was already handed over to the courier, these charges are non-refundable. Do you still wish to proceed?`;
            }

            setConfirmModal({
                show: true,
                title,
                message: msg,
                onConfirm: async () => {
                    setConfirmModal(prev => ({ ...prev, loading: true }));
                    try {
                        await api.cancelOrder(orderId);
                        toast.success("Order cancelled successfully");
                        handleRefresh();
                    } catch (err) {
                        toast.error(err?.data?.message || err?.message || "Failed to cancel order");
                    } finally {
                        setConfirmModal({ show: false, title: '', message: '', onConfirm: null, loading: false });
                        setCancelling(null);
                    }
                }
            });
        } catch (err) {
            toast.error("Unable to process cancellation check.");
            setCancelling(null);
        }
    }, [handleRefresh]);

    const handleCancelItem = useCallback((orderId, productId, productName) => {
        setConfirmModal({
            show: true,
            title: "Cancel Item?",
            message: `Are you sure you want to cancel "${productName}" from this order?`,
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, loading: true }));
                try {
                    await api.cancelOrderItem(orderId, productId);
                    toast.success("Item cancelled successfully");
                    handleRefresh();
                } catch (err) {
                    toast.error(err?.data?.message || err?.message || "Failed to cancel item");
                } finally {
                    setConfirmModal({ show: false, title: '', message: '', onConfirm: null, loading: false });
                }
            }
        });
    }, [handleRefresh]);

    useEffect(() => {
        if (!authLoading && !token) {
            window.location.href = "/login";
        }
    }, [authLoading, token]);

    if (authLoading || !token) {
        return (
            <div className="min-h-screen bg-[#fcfdfe] flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin" />
                    <p className="text-slate-400 font-bold text-xs uppercase tracking-[0.2em]">Authenticating...</p>
                </div>
            </div>
        );
    }

    return (
        <>
            <div className="min-h-screen bg-[#f8faff] pb-20">
                <div className="container mx-auto px-4 py-8 max-w-5xl">
                    {/* Header Section */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                        <div className="space-y-1">
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                <ShoppingBag className="text-indigo-600" size={32} />
                                My Orders
                            </h1>
                            <p className="text-slate-500 font-medium text-sm">
                                Manage your recent purchases and track shipments
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            <button
                                onClick={handleRefresh}
                                className="h-11 px-5 rounded-2xl bg-white border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 transition-all flex items-center gap-2 shadow-sm active:scale-95"
                            >
                                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                                Sync Recent
                            </button>
                        </div>
                    </div>

                    {/* Filters */}
                    <div className="flex items-center gap-2 p-1.5 bg-white/60 backdrop-blur-md border border-white rounded-[24px] shadow-sm mb-8 overflow-x-auto no-scrollbar">
                        {[
                            { id: 'ALL', label: 'All Orders', icon: Package },
                            { id: 'ACTIVE', label: 'In Progress', icon: RefreshCw },
                            { id: 'DELIVERED', label: 'Completed', icon: CheckCircle2 },
                            { id: 'CANCELLED', label: 'Cancelled', icon: X }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveFilter(tab.id)}
                                className={`flex items-center gap-2.5 px-6 py-2.5 rounded-2xl text-xs font-black transition-all whitespace-nowrap ${
                                    activeFilter === tab.id 
                                        ? "bg-slate-900 text-white shadow-xl shadow-slate-200 scale-[1.02]" 
                                        : "text-slate-500 hover:text-slate-900 hover:bg-white"
                                }`}
                            >
                                <tab.icon size={14} className={activeFilter === tab.id && tab.id === 'ACTIVE' ? "animate-spin-slow" : ""} />
                                {tab.label.toUpperCase()}
                            </button>
                        ))}
                    </div>

                    {loading && filteredOrders.length === 0 ? (
                        <div className="space-y-6">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-64 animate-pulse rounded-[32px] border border-slate-100 bg-white" />
                            ))}
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="bg-white rounded-[40px] border border-slate-100 p-16 text-center shadow-sm">
                            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                                <PackageSearch className="w-10 h-10 text-slate-200" />
                            </div>
                            <h2 className="text-2xl font-bold text-slate-900 mb-2">No orders found</h2>
                            <p className="text-slate-500 mb-8 max-w-xs mx-auto">We couldn't find any orders matching your criteria. Try adjusting your filters.</p>
                            <button 
                                onClick={() => setActiveFilter('ALL')}
                                className="h-12 px-8 bg-indigo-600 text-white rounded-2xl font-bold text-sm hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
                            >
                                View All Orders
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-8">
                            {filteredOrders.map((order) => {
                                const status = normalizeOrderStatus(order.status);
                                const isCancelled = status === 'CANCELLED';
                                const isDelivered = status === 'DELIVERED';
                                const orderItems = order.items || order.cartItems || [];
                                
                                return (
                                    <div key={order._id} className="group bg-white rounded-[32px] border border-slate-200 overflow-hidden shadow-[0_2px_15px_rgba(0,0,0,0.02)] hover:shadow-[0_20px_40px_rgba(0,0,0,0.06)] transition-all duration-500">
                                        {/* Order Card Header */}
                                        <div className="bg-slate-50/50 px-8 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                                            <div className="flex items-center gap-6">
                                                <div>
                                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Order ID</p>
                                                    <p className="text-sm font-black text-slate-900 font-mono tracking-tight">#{formatOrderNumber(order._id)}</p>
                                                </div>
                                                <div className="h-8 w-px bg-slate-200 hidden sm:block" />
                                                <div>
                                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Order Date</p>
                                                    <p className="text-sm font-bold text-slate-600">{formatIndianDate(order.createdAt)}</p>
                                                </div>
                                                <div className="h-8 w-px bg-slate-200 hidden sm:block" />
                                                <div>
                                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Total Amount</p>
                                                    <div className="flex flex-col">
                                                        <p className="text-indigo-600 font-black text-sm tracking-tight">{formatMoney(Number(order.walletAmount || 0) + Number(order.razorpayAmount || 0))}</p>
                                                        {(order.walletAmount > 0 && order.razorpayAmount > 0) && (
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                            <span className="text-[8px] font-black bg-slate-100 text-slate-500 px-1 rounded flex items-center gap-0.5"><Wallet size={8}/> {formatMoney(order.walletAmount)}</span>
                                                            <span className="text-[8px] font-black bg-slate-100 text-slate-500 px-1 rounded flex items-center gap-0.5"><CreditCard size={8}/> {formatMoney(order.razorpayAmount)}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                {!isCancelled && (
                                                    <button 
                                                        onClick={() => handleDownloadInvoice(order)}
                                                        className="h-10 px-4 bg-white border border-slate-200 rounded-xl text-[10px] font-black text-slate-600 hover:border-indigo-600 hover:text-indigo-600 transition-all flex items-center gap-2 shadow-sm"
                                                    >
                                                        <FileText size={14} />
                                                        INVOICE
                                                    </button>
                                                )}
                                                <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                                                    isCancelled ? 'bg-rose-50 text-rose-600' :
                                                    isDelivered ? 'bg-emerald-50 text-emerald-600' :
                                                    'bg-indigo-50 text-indigo-600'
                                                }`}>
                                                    {status}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Order Card Body */}
                                        <div className="p-8">
                                            <div className="grid grid-cols-1 gap-8">
                                                {orderItems.map((item, idx) => {
                                                    const product = item.product;
                                                    const imgPath = product?.images?.[0] || product?.productImages?.[0] || item.productImage || "";
                                                    const productImage = getProductImageUrl(imgPath);

                                                    return (
                                                        <div key={idx} className="flex gap-6 items-start">
                                                            <div className="w-24 h-24 rounded-2xl border border-slate-100 bg-white p-2 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                                                <img 
                                                                    src={productImage} 
                                                                    alt={item.productName} 
                                                                    className="w-full h-full object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-110"
                                                                    onError={(e) => { e.target.src = "https://placehold.co/200x200?text=MED"; }}
                                                                />
                                                            </div>
                                                            <div className="flex-1 min-w-0 py-1">
                                                                <div className="flex justify-between items-start gap-4 mb-2">
                                                                    <h3 className="text-lg font-black text-slate-900 tracking-tight leading-tight hover:text-indigo-600 transition-colors">
                                                                        {item.productName}
                                                                    </h3>
                                                                    <p className="text-lg font-black text-slate-900 shrink-0">{formatMoney(item.lineTotal || (item.price * item.quantity))}</p>
                                                                </div>
                                                                <div className="flex items-center gap-4 text-xs font-bold text-slate-400 mb-4">
                                                                    <span>Qty: {item.quantity}</span>
                                                                    <span className="w-1 h-1 rounded-full bg-slate-200" />
                                                                    <span>Price: {formatMoney(item.price)}</span>
                                                                    <span className="w-1 h-1 rounded-full bg-slate-200" />
                                                                    <span className="bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded text-[9px] font-black uppercase">#{formatOrderNumber(order._id)}</span>
                                                                    {item.isCancelled && (
                                                                        <span className="ml-2 px-2 py-0.5 bg-rose-50 text-rose-600 text-[10px] rounded uppercase tracking-widest font-black">Item Cancelled</span>
                                                                    )}
                                                                </div>
                                                                <div className="flex items-center gap-3">
                                                                    <Link 
                                                                        href={`/products/${item.product?._id || item.product}`}
                                                                        className="text-[10px] font-black text-indigo-600 uppercase tracking-widest hover:underline flex items-center gap-1"
                                                                    >
                                                                        View Details <ChevronRight size={12} />
                                                                    </Link>

                                                                    {item.isCancelled && (
                                                                        <Link 
                                                                            href={`/refund/${order._id}?lineItem=${item.product?._id || item.product}`}
                                                                            className="text-[10px] font-black text-emerald-600 uppercase tracking-widest hover:underline flex items-center gap-1"
                                                                        >
                                                                            Refund Status <ChevronRight size={12} />
                                                                        </Link>
                                                                    )}
                                                                    
                                                                    {!item.isCancelled && !isCancelled && ["PLACED", "CONFIRMED", "DISPATCHED"].includes(status) && (
                                                                        <button
                                                                            onClick={() => handleCancelItem(order._id, item.product?._id || item.product, item.productName)}
                                                                            disabled={cancelling === order._id}
                                                                            className="text-[10px] font-black text-rose-600 uppercase tracking-widest hover:bg-rose-50 px-2 py-0.5 rounded transition-colors disabled:opacity-50"
                                                                        >
                                                                            {cancelling === order._id ? "Processing..." : "Cancel Item"}
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* Tracking & Progress */}
                                            {!isCancelled && (
                                                <div className="mt-10 pt-10 border-t border-slate-50">
                                                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                                                        <div className="flex-1 max-w-lg">
                                                            <div className="flex items-center justify-between mb-6">
                                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Live Tracking</p>
                                                                {order.shiprocketAwb && (
                                                                    <button 
                                                                        onClick={() => openTracking(order._id)}
                                                                        className="text-indigo-600 font-black text-[10px] uppercase tracking-widest hover:bg-indigo-50 px-3 py-1 rounded-lg transition-all"
                                                                    >
                                                                        View Journey
                                                                    </button>
                                                                )}
                                                            </div>
                                                            
                                                            {/* Pixel-Perfect Reference Stepper */}
                                                            <div className="mt-8 mb-12 px-2">
                                                                {(() => {
                                                                    const stages = [
                                                                        { key: "PLACED", label: "Order Placed", icon: ClipboardList },
                                                                        { key: "CONFIRMED", label: "Order Confirmed", icon: Package },
                                                                        { key: "DISPATCHED", label: "Shipped", icon: Truck },
                                                                        { key: "DELIVERED", label: "Delivered", icon: Home }
                                                                    ];
                                                                    const statusMap = { "PLACED": 0, "CONFIRMED": 1, "DISPATCHED": 2, "DELIVERED": 3 };
                                                                    const currentIdx = statusMap[status] ?? 0;

                                                                    return (
                                                                        <div className="relative">
                                                                            {/* Progress Bar Row */}
                                                                            <div className="relative h-14 flex items-center mb-6">
                                                                                {/* Background Track */}
                                                                                <div className="absolute left-[12.5%] right-[12.5%] h-2 bg-slate-100 rounded-full" />
                                                                                
                                                                                {/* Active Track */}
                                                                                <div 
                                                                                    className="absolute left-[12.5%] h-2 bg-indigo-600 rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(79,70,229,0.3)]"
                                                                                    style={{ width: `${Math.max(0, (currentIdx / 3) * 75)}%` }}
                                                                                />

                                                                                {/* Nodes Row */}
                                                                                <div className="grid grid-cols-4 w-full relative z-10">
                                                                                    {stages.map((stage, idx) => {
                                                                                        const isPassed = idx <= currentIdx;
                                                                                        return (
                                                                                            <div key={stage.key} className="flex justify-center">
                                                                                                <div className={`w-10 h-10 rounded-full border-[4px] border-white shadow-xl flex items-center justify-center transition-all duration-500 ${
                                                                                                    isPassed ? "bg-indigo-600 shadow-indigo-100" : "bg-white shadow-slate-100"
                                                                                                }`}>
                                                                                                    {isPassed ? (
                                                                                                        <div className="w-4 h-4 rounded-full border-2 border-white flex items-center justify-center">
                                                                                                            <Check size={8} className="text-white stroke-[4]" />
                                                                                                        </div>
                                                                                                    ) : (
                                                                                                        <div className="w-3 h-3 rounded-full border-2 border-slate-200" />
                                                                                                    )}
                                                                                                </div>
                                                                                            </div>
                                                                                        );
                                                                                    })}
                                                                                </div>
                                                                            </div>

                                                                            {/* Icons & Labels Row */}
                                                                            <div className="grid grid-cols-4 w-full">
                                                                                {stages.map((stage, idx) => {
                                                                                    const isPassed = idx <= currentIdx;
                                                                                    const Icon = stage.icon;
                                                                                    return (
                                                                                        <div key={stage.key} className={`flex flex-col items-center transition-all duration-500 ${isPassed ? "opacity-100" : "opacity-30"}`}>
                                                                                            <div className={`p-4 rounded-[20px] mb-3 transition-colors ${isPassed ? "bg-indigo-50 text-indigo-700" : "bg-slate-50 text-slate-400"}`}>
                                                                                                <Icon size={24} />
                                                                                            </div>
                                                                                            <div className="text-center">
                                                                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Order</p>
                                                                                                <p className={`text-xs font-black tracking-tight ${isPassed ? "text-slate-900" : "text-slate-400"}`}>
                                                                                                    {stage.label}
                                                                                                </p>
                                                                                            </div>
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-3">
                                                            {status === 'PLACED' || status === 'CONFIRMED' || status === 'DISPATCHED' ? (
                                                                <button
                                                                    onClick={() => handleCancelOrder(order)}
                                                                    disabled={cancelling === order._id}
                                                                    className="h-12 px-8 rounded-2xl bg-rose-50 text-rose-600 font-black text-xs uppercase tracking-widest hover:bg-rose-600 hover:text-white transition-all shadow-sm active:scale-95 disabled:opacity-50"
                                                                >
                                                                    {cancelling === order._id ? "Processing..." : "Cancel Order"}
                                                                </button>
                                                            ) : status === 'DELIVERED' ? (
                                                                <Link
                                                                    href={`/support?topic=return&orderId=${order._id}`}
                                                                    className="h-12 px-8 rounded-2xl bg-white border-2 border-indigo-600 text-indigo-600 font-black text-xs uppercase tracking-widest hover:bg-indigo-50 transition-all shadow-sm active:scale-95"
                                                                >
                                                                    Help & Support
                                                                </Link>
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Payment Smart Tracking Timeline */}
                                            {order.paymentTimeline && order.paymentTimeline.length > 0 && (
                                                <div className="mt-8 pt-8 border-t border-slate-50">
                                                    <div className="flex items-center gap-2 mb-4">
                                                        <ShieldCheck className="text-emerald-500" size={16} />
                                                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Payment Audit Trail</h4>
                                                    </div>
                                                    <div className="bg-slate-50/50 rounded-2xl p-4 space-y-3">
                                                        {order.paymentTimeline.map((evt, eIdx) => (
                                                            <div key={eIdx} className="flex items-start gap-3">
                                                                <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${evt.status === 'failed' ? 'bg-rose-500' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]'}`} />
                                                                <div className="flex-1">
                                                                    <div className="flex items-center justify-between">
                                                                        <p className="text-[10px] font-black text-slate-800 uppercase tracking-tight">{evt.event.replace(/_/g, ' ')}</p>
                                                                        <span className="text-[9px] font-bold text-slate-400">{new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                    </div>
                                                                    <p className="text-[10px] font-bold text-slate-500">{evt.message}</p>
                                                                    {evt.reference && (
                                                                        <p className="text-[8px] font-mono text-slate-400 mt-0.5">Ref: {evt.reference}</p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {isCancelled && (
                                                <Link 
                                                    href={`/refund/${order._id}`}
                                                    className="mt-8 block overflow-hidden rounded-[24px] border border-slate-100 bg-white shadow-sm hover:shadow-md hover:border-indigo-100 transition-all active:scale-[0.98] cursor-pointer"
                                                >
                                                    <div className="p-6 flex items-start gap-4">
                                                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                                                            order.refundStatus === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                                                            order.refundStatus === 'failed' ? 'bg-rose-50 text-rose-600' :
                                                            'bg-indigo-50 text-indigo-600'
                                                        }`}>
                                                            {order.refundStatus === 'completed' ? <CheckCircle2 size={24} /> : 
                                                                order.refundStatus === 'failed' ? <X size={24} /> : 
                                                                <RefreshCw className="animate-spin-slow" size={24} />}
                                                        </div>
                                                        <div className="flex-1">
                                                            <div className="flex items-center justify-between mb-1">
                                                                <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
                                                                    {order.refundStatus === 'completed' ? 'Refund Credited' : 
                                                                        order.refundStatus === 'processing' ? 'Refund in Progress' : 
                                                                        order.refundStatus === 'failed' ? 'Refund Failed' : 'Refund Initiated'}
                                                                    <ChevronRight size={14} className="text-slate-300" />
                                                                </h4>
                                                                <span className="text-[10px] font-black text-slate-400 font-mono">ID: {order.refundId || order.razorpayRefundId || 'N/A'}</span>
                                                            </div>
                                                            <p className="text-xs font-bold text-slate-500 leading-relaxed mb-4">
                                                                {order.refundStatus === 'completed' 
                                                                    ? `A full refund of ${formatMoney(
                                                                        (order.status === 'CANCELLED' || order.orderStatus === 'CANCELLED') 
                                                                        ? (Number(order.walletAmount || 0) + Number(order.razorpayAmount || 0))
                                                                        : ((Number(order.walletAmountRefunded || 0) + Number(order.razorpayAmountRefunded || 0)) || order.refundAmount)
                                                                    )} has been successfully credited to your original payment source. Click to view details.`
                                                                    : `Your refund of ${formatMoney(
                                                                        (order.status === 'CANCELLED' || order.orderStatus === 'CANCELLED') 
                                                                        ? (Number(order.walletAmount || 0) + Number(order.razorpayAmount || 0))
                                                                        : ((Number(order.walletAmountRefunded || 0) + Number(order.razorpayAmountRefunded || 0)) || order.refundAmount)
                                                                    )} is being processed. It usually takes 5-7 business days to reflect in your account.`
                                                                }
                                                            </p>
                                                            
                                                            {/* Refund Timeline */}
                                                            {order.refundStatus !== 'completed' && order.refundStatus !== 'none' && (
                                                                <div className="flex items-center gap-6 py-3 px-4 bg-slate-50 rounded-xl">
                                                                    <div>
                                                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Estimated Credit</p>
                                                                        <p className="text-[11px] font-bold text-slate-700">
                                                                            {order.refundExpectedCreditEndDate 
                                                                                ? new Date(order.refundExpectedCreditEndDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                                                                : 'Within 7 Days'}
                                                                        </p>
                                                                    </div>
                                                                    <div className="h-6 w-px bg-slate-200" />
                                                                    <div>
                                                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Source</p>
                                                                        <p className="text-[11px] font-bold text-slate-700">{order.razorpayVpa || order.razorpayBank || 'Original Source'}</p>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {order.refundStatus === 'failed' && (
                                                        <div className="px-6 py-3 bg-rose-50 border-t border-rose-100 flex items-center justify-between">
                                                            <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest">Reason: {order.refundFailureReason || 'Bank gateway timeout'}</p>
                                                            <span className="text-[10px] font-black text-rose-600 underline">Contact Support</span>
                                                        </div>
                                                    )}
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Enhanced Tracking Modal */}
            {trackingOrderId && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-[40px] w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="p-8 border-b border-slate-50 flex items-center justify-between sticky top-0 bg-white z-10">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                                    <Truck size={24} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Track Journey</h3>
                                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Real-time Logistics</p>
                                </div>
                            </div>
                            <button onClick={() => setTrackingOrderId(null)} className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-colors">
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-8 overflow-y-auto max-h-[calc(90vh-120px)]">
                            {trackingLoading ? (
                                <div className="py-20 flex flex-col items-center gap-6">
                                    <div className="w-12 h-12 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin" />
                                    <p className="text-slate-400 font-bold text-xs uppercase tracking-widest animate-pulse">Fetching updates...</p>
                                </div>
                            ) : trackingData ? (
                                <div className="space-y-8">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-900 rounded-[32px] p-8 text-white">
                                        <div>
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Current Status</p>
                                            <p className="text-xl font-black text-indigo-400">{trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.current_status || 'In Transit'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">Expected Delivery</p>
                                            <p className="text-xl font-black">{trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.edd || 'Calculating...'}</p>
                                        </div>
                                    </div>

                                    {/* Shiprocket Delivery Confirmation Details */}
                                    {trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.current_status?.toLowerCase() === 'delivered' && (
                                        <div className="bg-emerald-50 border border-emerald-100 rounded-[32px] p-8">
                                            <div className="flex items-center gap-3 mb-6">
                                                <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                                                    <Check size={16} />
                                                </div>
                                                <h4 className="text-lg font-black text-emerald-900 tracking-tight">Delivery Confirmed</h4>
                                            </div>
                                            
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                                <div className="space-y-4">
                                                    <div>
                                                        <p className="text-[9px] font-black text-emerald-600/60 uppercase tracking-widest mb-1">Received By</p>
                                                        <p className="text-sm font-black text-emerald-900">
                                                            {trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.delivered_to || 'Recipient at Address'}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[9px] font-black text-emerald-600/60 uppercase tracking-widest mb-1">Delivery Time</p>
                                                        <p className="text-sm font-black text-emerald-900">
                                                            {trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.delivered_date || 'N/A'}
                                                        </p>
                                                    </div>
                                                </div>
                                                
                                                <div className="flex flex-col justify-end">
                                                    {trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.pod && (
                                                        <a 
                                                            href={trackingData?.tracking?.tracking_data?.shipment_track?.[0]?.pod}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="flex items-center justify-center gap-2 h-12 px-6 bg-white border border-emerald-200 rounded-2xl text-emerald-600 font-black text-[10px] uppercase tracking-widest hover:bg-emerald-600 hover:text-white transition-all shadow-sm"
                                                        >
                                                            View Delivery Proof
                                                            <ExternalLink size={14} />
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-8 pl-6 border-l-2 border-slate-100 ml-4">
                                        {(trackingData?.tracking?.tracking_data?.shipment_track_activities || []).map((activity, idx) => (
                                            <div key={idx} className="relative flex flex-col gap-1">
                                                <div className={`absolute left-[-35px] top-1 w-5 h-5 rounded-full border-4 ${idx === 0 ? 'bg-indigo-600 border-white shadow-lg shadow-indigo-100' : 'bg-slate-200 border-white'}`} />
                                                <div className="flex justify-between items-center">
                                                    <h4 className={`font-black text-sm uppercase tracking-tight ${idx === 0 ? 'text-slate-900' : 'text-slate-400'}`}>
                                                        {activity.status}
                                                    </h4>
                                                    <span className="text-[9px] font-bold text-slate-300">{activity.date}</span>
                                                </div>
                                                <p className="text-xs font-medium text-slate-500">{activity.activity}</p>
                                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">{activity.location || 'Central Hub'}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="py-20 text-center">
                                    <Info className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                                    <p className="text-slate-500 font-bold">Tracking information will be available once the order is picked up.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Premium Confirmation Modal */}
            {confirmModal.show && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4">
                    <div className="bg-white rounded-[40px] w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="p-10 text-center">
                            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-8 ${confirmModal.title.includes('⚠️') ? 'bg-rose-50 text-rose-600' : 'bg-indigo-50 text-indigo-600'}`}>
                                {confirmModal.title.includes('⚠️') ? <Info size={40} /> : <X size={40} />}
                            </div>
                            <h3 className="text-2xl font-black text-slate-900 tracking-tight mb-4">{confirmModal.title}</h3>
                            <p className="text-slate-500 font-bold leading-relaxed mb-10">{confirmModal.message}</p>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <button 
                                    onClick={() => setConfirmModal({ show: false, title: '', message: '', onConfirm: null, loading: false })}
                                    disabled={confirmModal.loading}
                                    className="h-14 rounded-2xl bg-slate-100 text-slate-600 font-black text-xs uppercase tracking-widest hover:bg-slate-200 transition-all disabled:opacity-50"
                                >
                                    Go Back
                                </button>
                                <button 
                                    onClick={confirmModal.onConfirm}
                                    disabled={confirmModal.loading}
                                    className={`h-14 rounded-2xl text-white font-black text-xs uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 ${
                                        confirmModal.title.includes('⚠️') 
                                            ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-100' 
                                            : 'bg-slate-900 hover:bg-black shadow-slate-200'
                                    }`}
                                >
                                    {confirmModal.loading ? (
                                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    ) : (
                                        "Confirm"
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
