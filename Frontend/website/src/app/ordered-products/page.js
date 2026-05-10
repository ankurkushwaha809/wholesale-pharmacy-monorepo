'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight, Clock, ExternalLink, FileImage, FileText, Info, MapPin, Package, PackageSearch, RefreshCw, RotateCcw, ShoppingBag, Truck, X, Eye, Wallet } from 'lucide-react';
import { useAppContext } from '@/context/context';
import * as api from '@/api';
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
    const { token, user, authLoading } = useAppContext();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize] = useState(100);
    const [total, setTotal] = useState(0);
    const [cache, setCache] = useState({});
    const [trackingOrderId, setTrackingOrderId] = useState(null);
    const [trackingData, setTrackingData] = useState(null);
    const [trackingLoading, setTrackingLoading] = useState(false);
    const [cancelling, setCancelling] = useState(null);
    const [activeFilter, setActiveFilter] = useState('ALL');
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
                let orders = [];
                let total = 0;

                if (Array.isArray(data)) {
                    orders = data;
                    total = data.length;
                } else if (data && Array.isArray(data.orders)) {
                    orders = data.orders;
                    total = Number(data.total) || 0;
                }

                setOrders(orders);
                setTotal(total);

                setCache((prevCache) => ({
                    ...prevCache,
                    [cacheKey]: {
                        orders,
                        total,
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

    const allProducts = useMemo(() => flattenOrderedProducts(orders), [orders]);
    
    const filteredProducts = useMemo(() => {
        if (activeFilter === 'ALL') return allProducts;
        if (activeFilter === 'ACTIVE') {
            return allProducts.filter(item => 
                !item.isCancelled && 
                !item.isDelivered && 
                ['PLACED', 'CONFIRMED', 'DISPATCHED'].includes(String(item.status || '').toUpperCase())
            );
        }
        if (activeFilter === 'DELIVERED') {
            return allProducts.filter(item => item.isDelivered && !item.isCancelled);
        }
        if (activeFilter === 'CANCELLED') {
            return allProducts.filter(item => item.isCancelled);
        }
        return allProducts;
    }, [allProducts, activeFilter]);

    const deliveredCount = allProducts.filter((item) => item.isDelivered).length;
    const pendingCount = orderedProducts.length - deliveredCount;

    const handleDownloadInvoice = useCallback((orderId) => {
        const order = orders.find((entry) => String(entry?._id) === String(orderId));
        downloadOrderInvoicePdf(order, { buyer: user });
    }, [orders, user]);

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

    const handleCancelOrder = useCallback((item) => {
        const orderId = item.orderId;
        const status = String(item.status || '').toUpperCase();
        const shippingCharge = Number(item.shiprocketCourierRate || item.shiprocketChargeAmount || 0);
        
        let confirmMsg = "Are you sure you want to cancel this order? This action cannot be undone.";
        if (status === 'DISPATCHED' && shippingCharge > 0) {
            confirmMsg = `This order is already in the dispatch phase. If the shipment cannot be voided by the courier, a logistics fee of ₹${shippingCharge.toFixed(2)} might be deducted from your refund. Do you want to proceed?`;
        }

        if (!window.confirm(confirmMsg)) return;
        
        setCancelling(orderId);
        api.cancelOrder(orderId)
            .then(() => {
                alert("Order cancelled successfully.");
                handleRefresh();
            })
            .catch((err) => {
                alert(err?.message || "Failed to cancel order.");
            })
            .finally(() => setCancelling(null));
    }, [handleRefresh]);

    const handleCancelItem = useCallback((item) => {
        const { orderId, productId, productName } = item;
        const status = String(item.status || '').toUpperCase();
        
        if (!window.confirm(`Are you sure you want to cancel ${productName}? This will trigger a partial refund if you have already paid.`)) return;
        
        setCancelling(`${orderId}_${productId}`);
        api.cancelOrderItem(orderId, productId)
            .then(() => {
                alert(`${productName} cancelled successfully.`);
                handleRefresh();
            })
            .catch((err) => {
                alert(err?.message || `Failed to cancel ${productName}.`);
            })
            .finally(() => setCancelling(null));
    }, [handleRefresh]);

    useEffect(() => {
        if (!authLoading && !token) {
            window.location.href = "/login";
        }
    }, [authLoading, token]);

    if (authLoading || !token) {
        return (
            <div className="min-h-screen bg-gray-50 px-4 py-8">
                <div className="container mx-auto max-w-6xl space-y-8">
                    <div className="h-10 w-48 animate-pulse rounded bg-gray-200" />
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-40 animate-pulse rounded-xl border border-gray-100 bg-white" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#f8faff]">
            <div className="container mx-auto px-4 py-6 max-w-6xl">
                {/* Page Header */}
                <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-6">
                    <div className="space-y-2">
                        <button
                            type="button"
                            onClick={() => window.history.back()}
                            className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-indigo-600 transition-colors uppercase tracking-widest"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            Back
                        </button>
                        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Orders History</h1>
                        <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <span>{allProducts.length} Items</span>
                            <span className="text-slate-200">/</span>
                            <span className="text-emerald-600">{deliveredCount} Arrived</span>
                            {total > allProducts.length && (
                                <span className="text-amber-500">{total} Total</span>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 p-1.5 bg-white border border-slate-100 rounded-2xl shadow-sm overflow-x-auto no-scrollbar">
                        {[
                            { id: 'ALL', label: 'All Orders', icon: ShoppingBag },
                            { id: 'ACTIVE', label: 'Processing', icon: RefreshCw },
                            { id: 'DELIVERED', label: 'Delivered', icon: Truck },
                            { id: 'CANCELLED', label: 'Cancelled', icon: X }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveFilter(tab.id)}
                                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                                    activeFilter === tab.id 
                                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100 scale-[1.02]" 
                                        : "text-slate-400 hover:text-slate-900 hover:bg-slate-50"
                                }`}
                            >
                                <tab.icon size={12} className={activeFilter === tab.id && tab.id === 'ACTIVE' ? "animate-spin-slow" : ""} />
                                {tab.label}
                                {activeFilter === tab.id && (
                                    <span className={`ml-1 px-1.5 py-0.5 rounded-md text-[8px] ${activeFilter === 'ALL' ? 'bg-indigo-500 text-white' : 'bg-white/20'}`}>
                                        {filteredProducts.length}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={handleRefresh}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-white border border-slate-200 px-5 py-2.5 text-[10px] font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-all shadow-sm active:scale-95"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        Sync Orders
                    </button>
                </div>

                {(loading && filteredProducts.length === 0) ? (
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-100 bg-white" />
                        ))}
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center max-w-xl mx-auto shadow-sm">
                        <PackageSearch className="w-16 h-16 mx-auto text-slate-200 mb-4" />
                        <h2 className="text-2xl font-bold text-gray-900 mb-2">No results found</h2>
                        <p className="text-slate-500 font-medium">Try changing your filter or sync your orders.</p>
                        <button onClick={handleRefresh} className="mt-6 text-indigo-600 font-black text-xs uppercase tracking-widest hover:underline">Sync Now</button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {filteredProducts.map((item) => {
                            const meta = getOrderStatusMeta(item.status);
                            const isDelivered = item.isDelivered;
                            const isCancelled = String(item.status || '').toUpperCase() === 'CANCELLED';
                            const canViewRefund = isCancelled;
                            const canReturnOrder = isDelivered && !canViewRefund;
                            const productImage = item.productImage || "/placeholder.png";
                            
                            return (
                                <div
                                    key={item.id}
                                    className="bg-white rounded-2xl border border-slate-200 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)] transition-all hover:shadow-[0_8px_30px_rgba(0,0,0,0.04)]"
                                >
                                    <div className="flex flex-col lg:flex-row gap-6">
                                        {/* Left: Product Image Section */}
                                        <div className="w-full lg:w-[180px] shrink-0">
                                            <p className="text-[9px] font-black text-slate-300 mb-3 uppercase tracking-widest">Showcase</p>
                                            <div className="flex gap-2.5">
                                                <div className="flex-1 aspect-square rounded-xl border border-slate-50 bg-slate-50/30 p-4 flex items-center justify-center relative group">
                                                    <img
                                                        src={productImage}
                                                        alt={item.productName}
                                                        className="w-full h-full object-contain transition-transform group-hover:scale-110 duration-500"
                                                        onError={(e) => { e.target.src = "https://placehold.co/400x400?text=Product"; }}
                                                    />
                                                </div>
                                                <div className="flex flex-col gap-1.5">
                                                    <div className="w-10 h-10 rounded-full border-2 border-indigo-600 p-0.5 flex items-center justify-center bg-white shadow-sm overflow-hidden">
                                                        <img src={productImage} className="w-full h-full object-contain" alt="thumb" />
                                                    </div>
                                                    <div className="w-10 h-10 rounded-full border border-slate-100 p-0.5 flex items-center justify-center bg-slate-50 overflow-hidden opacity-20">
                                                        <img src={productImage} className="w-full h-full object-contain grayscale" alt="thumb" />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Right: Info Section */}
                                        <div className="flex-1 flex flex-col min-w-0">
                                            {/* Header Row */}
                                            <div className="flex flex-wrap items-start justify-between gap-4 mb-1">
                                                <div className="space-y-0.5">
                                                    <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest">Ordered Item</p>
                                                    <div className="flex items-center gap-2">
                                                        <h2 className="text-xl font-black text-slate-900 tracking-tight">{item.productName}</h2>
                                                        {(item.isCancelled || String(item.status || '').toUpperCase() === 'CANCELLED') && (
                                                            <span className="bg-red-100 text-red-600 text-[8px] font-black px-2 py-0.5 rounded uppercase tracking-tighter">ITEM CANCELLED</span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Invoice Button */}
                                                <button 
                                                    onClick={() => handleDownloadInvoice(item.orderId)}
                                                    disabled={isCancelled}
                                                    className="inline-flex items-center gap-2 px-4 py-1.5 bg-slate-50 rounded-full border border-slate-100 text-[10px] font-black text-slate-600 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 transition-all disabled:opacity-20 shadow-sm"
                                                >
                                                    <FileText size={12} />
                                                    INVOICE
                                                </button>
                                            </div>

                                            {/* Meta Info */}
                                            <div className="text-[10px] font-bold text-slate-400 flex items-center gap-2 mb-3">
                                                <span className="text-slate-900 bg-slate-100 px-2 py-0.5 rounded">#{formatOrderNumber(item.orderId)}</span>
                                                <span className="text-slate-200">•</span>
                                                <span>{item.orderDate ? formatIndianDate(item.orderDate) : 'Recently'}</span>
                                            </div>

                                            <div className="flex flex-col gap-4 mb-4">
                                                <div className="flex items-center gap-4 text-[12px]">
                                                    <span className="text-slate-500 font-bold">Qty <span className="text-slate-900 ml-1">{item.quantity}</span></span>
                                                    <span className="text-slate-200">|</span>
                                                    <span className="text-slate-500 font-bold">Stage <span className="text-indigo-600 ml-1 uppercase tracking-wider">{item.progressLabel || 'Placed'}</span></span>
                                                    <span className="text-slate-200">|</span>
                                                    <div className="flex flex-col">
                                                        <span className="text-base font-black text-slate-900">{formatMoney(item.lineTotal || 0)}</span>
                                                        {item.walletAmount > 0 && item.razorpayAmount > 0 ? (
                                                            <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-tight">
                                                                Wallet ({formatMoney(item.walletAmount)}) + UPI ({formatMoney(item.razorpayAmount)})
                                                            </span>
                                                        ) : item.walletAmount > 0 && item.razorpayAmount === 0 ? (
                                                            <span className="text-[10px] text-purple-600 font-bold uppercase tracking-tight">
                                                                Wallet ({formatMoney(item.walletAmount)})
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-tight">
                                                                {item.paymentMethod}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {(isCancelled || item.status === 'RETURNED') && item.refundDeduction > 0 && (
                                                    <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 flex items-start gap-3">
                                                        <Info className="w-4 h-4 text-amber-600 mt-0.5" />
                                                        <div className="space-y-1">
                                                            <p className="text-[10px] font-black text-amber-700 uppercase tracking-widest">Adjustment Applied</p>
                                                            <p className="text-xs font-bold text-amber-900">
                                                                A deduction of <span className="text-rose-600">{formatMoney(item.refundDeduction)}</span> was applied for: <span className="text-slate-600">{item.refundDeductionReason || 'Logistics costs'}</span>
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                                                <div className="flex items-center gap-3">
                                                    {item.productId && (
                                                        <Link
                                                            href={`/products/${item.productId}`}
                                                            className="h-10 px-6 bg-indigo-700 text-white text-[10px] font-black rounded-full hover:bg-indigo-800 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-100 active:scale-95"
                                                        >
                                                            <Eye size={14} />
                                                            VIEW ITEM
                                                        </Link>
                                                    )}
                                                    {canViewRefund && (
                                                        <Link
                                                            href={`/refund/${encodeURIComponent(item.orderId || '')}?lineItem=${encodeURIComponent(item.id || '')}`}
                                                            className="h-10 px-6 bg-rose-50 text-rose-600 text-[10px] font-black rounded-full hover:bg-rose-100 transition-all flex items-center justify-center gap-2 shadow-sm shadow-rose-50 active:scale-95"
                                                        >
                                                            <Wallet size={14} />
                                                            REFUND
                                                        </Link>
                                                    )}
                                                    {['PLACED', 'CONFIRMED'].includes(String(item.status || '').toUpperCase()) && !isCancelled && !item.isCancelled && (
                                                        <button
                                                            onClick={() => handleCancelItem(item)}
                                                            disabled={cancelling === `${item.orderId}_${item.productId}`}
                                                            className="h-10 px-6 bg-rose-50 text-rose-600 text-[10px] font-black rounded-full hover:bg-rose-600 hover:text-white transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 active:scale-95"
                                                        >
                                                            {cancelling === `${item.orderId}_${item.productId}` ? (
                                                                <RefreshCw size={14} className="animate-spin" />
                                                            ) : (
                                                                <X size={14} />
                                                            )}
                                                            CANCEL ITEM
                                                        </button>
                                                    )}
                                                    {['PLACED', 'CONFIRMED', 'DISPATCHED'].includes(String(item.status || '').toUpperCase()) && !isCancelled && !item.isCancelled && (
                                                        <button
                                                            onClick={() => handleCancelOrder(item)}
                                                            disabled={cancelling === item.orderId}
                                                            className="h-10 px-6 bg-slate-100 text-slate-600 text-[10px] font-black rounded-full hover:bg-slate-900 hover:text-white transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 active:scale-95"
                                                        >
                                                            {cancelling === item.orderId ? (
                                                                <RefreshCw size={14} className="animate-spin" />
                                                            ) : (
                                                                <X size={14} />
                                                            )}
                                                            CANCEL ENTIRE ORDER
                                                        </button>
                                                    )}
                                                    {canReturnOrder && (
                                                        <Link
                                                            href={`/support?topic=return&orderId=${encodeURIComponent(item.orderId || '')}`}
                                                            className="h-10 px-6 bg-white border-2 border-indigo-700 text-indigo-700 text-[10px] font-black rounded-full hover:bg-indigo-50 transition-all flex items-center justify-center gap-2 active:scale-95"
                                                        >
                                                            <RefreshCw size={14} />
                                                            RETURN ORDER
                                                        </Link>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] italic">
                                                    {!item.shiprocketAwb ? "" : `AWB: ${item.shiprocketAwb}`}
                                                </div>
                                            </div>

                                            {/* Bottom Stepper */}
                                            <div className="mt-auto relative">
                                                {isCancelled || item.status === 'RETURNED' ? (
                                                    <div className="flex items-center gap-3 p-4 bg-rose-50 rounded-2xl border border-rose-100">
                                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isCancelled ? 'bg-rose-600' : 'bg-amber-600'} text-white shadow-lg shadow-rose-100`}>
                                                            {isCancelled ? <X size={20} /> : <RotateCcw size={20} />}
                                                        </div>
                                                        <div>
                                                            <p className={`text-[10px] font-black uppercase tracking-widest ${isCancelled ? 'text-rose-600' : 'text-amber-600'}`}>
                                                                {isCancelled ? 'Order Voided' : 'Returning to Origin'}
                                                            </p>
                                                            <p className="text-xs font-bold text-slate-600">
                                                                {isCancelled ? 'This order was cancelled and a refund has been initiated.' : 'The package is being returned back to our warehouse.'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="relative">
                                                        <div className="flex items-center justify-between relative px-2">
                                                            <div className="absolute top-[14px] left-8 right-8 h-1 bg-slate-100 rounded-full" />
                                                            {(() => {
                                                                const stages = [
                                                                    { key: "PLACED", label: "Placed", icon: ShoppingBag },
                                                                    { key: "CONFIRMED", label: "Confirmed", icon: Check },
                                                                    { key: "DISPATCHED", label: "Shipped", icon: Truck },
                                                                    { key: "DELIVERED", label: "Delivered", icon: CheckCircle2 }
                                                                ];
                                                                const statusMap = { "PLACED": 0, "CONFIRMED": 1, "DISPATCHED": 2, "DELIVERED": 3 };
                                                                const currentStatus = normalizeOrderStatus(item.status);
                                                                const currentIdx = statusMap[currentStatus] ?? 0;
                                                                return (
                                                                    <>
                                                                        <div 
                                                                            className="absolute top-[14px] left-8 h-1 bg-indigo-600 rounded-full transition-all duration-1000 shadow-[0_0_8px_rgba(79,70,229,0.3)]" 
                                                                            style={{ width: `${(currentIdx / 3) * 100}%` }} 
                                                                        />
                                                                        {stages.map((stage, idx) => {
                                                                            const Icon = stage.icon;
                                                                            const isDone = idx <= currentIdx;
                                                                            const isCurrent = idx === currentIdx;
                                                                            return (
                                                                                <div key={stage.key} className="relative z-10 flex flex-col items-center">
                                                                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center border-4 transition-all duration-700 ${
                                                                                        isDone 
                                                                                            ? "bg-indigo-600 border-white text-white shadow-md" 
                                                                                            : "bg-slate-50 border-white text-slate-300"
                                                                                    } ${isCurrent ? "scale-125 shadow-indigo-200" : ""}`}>
                                                                                        <Icon size={12} className={isCurrent ? "animate-pulse" : ""} />
                                                                                    </div>
                                                                                    <span className={`text-[9px] font-black mt-3 transition-colors uppercase tracking-widest ${isDone ? "text-indigo-600" : "text-slate-300"}`}>
                                                                                        {stage.label}
                                                                                    </span>
                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </>
                                                                );
                                                            })()}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Tracking Modal */}
            {trackingOrderId && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 overflow-y-auto">
                    <div className="bg-white rounded-[40px] w-full max-w-xl overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300 border border-slate-100">
                        <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-white sticky top-0 z-10">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                                    <Truck size={24} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Track Journey</h3>
                                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Real-time Logistics</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setTrackingOrderId(null)}
                                className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center text-slate-400 hover:text-slate-900 transition-colors"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-8 max-h-[70vh] overflow-y-auto">
                            {trackingLoading ? (
                                <div className="py-20 flex flex-col items-center gap-6">
                                    <div className="w-14 h-14 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin" />
                                    <p className="text-slate-400 font-black text-[10px] uppercase tracking-widest animate-pulse">Syncing Server...</p>
                                </div>
                            ) : (
                                <div className="space-y-8">
                                    {trackingData?.order && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-900 rounded-[32px] p-8 text-white">
                                            <div className="space-y-6">
                                                <div>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">AWB Number</p>
                                                    <p className="text-lg font-black">{trackingData.order.trackingNumber || "N/A"}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Expected By</p>
                                                    <div className="flex items-center gap-2">
                                                        <Calendar className="w-4 h-4 text-indigo-400" />
                                                        <p className="text-lg font-black">
                                                            {trackingData.order.edd 
                                                                ? new Date(trackingData.order.edd).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                                                : "Wait..."}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="space-y-6 md:text-right">
                                                <div>
                                                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">Carrier Partner</p>
                                                    <p className="text-lg font-black text-indigo-400">{trackingData.order.shiprocketCourierName || "Logistics"}</p>
                                                </div>
                                                {trackingData.order.trackingUrl && (
                                                    <a 
                                                        href={trackingData.order.trackingUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-2 bg-indigo-600 px-4 py-2 rounded-full text-xs font-black hover:bg-indigo-500 transition-colors"
                                                    >
                                                        LIVE PORTAL <ExternalLink size={12} />
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-10 pl-6 border-l-2 border-slate-50 ml-4">
                                        {(trackingData?.tracking?.tracking_data?.shipment_track_activities || []).length > 0 ? (
                                            trackingData.tracking.tracking_data.shipment_track_activities.map((activity, idx) => (
                                                <div key={idx} className="relative flex gap-10">
                                                    <div className={`absolute left-[-35px] top-1 w-6 h-6 rounded-full border-4 transition-all ${
                                                        idx === 0 
                                                            ? "bg-indigo-600 border-white shadow-lg" 
                                                            : "bg-slate-200 border-white"
                                                    }`} />

                                                    <div className="flex-1 pb-4">
                                                        <div className="flex justify-between items-start mb-2">
                                                            <h4 className={`font-black text-lg tracking-tight ${idx === 0 ? "text-slate-900" : "text-slate-400"}`}>
                                                                {activity.status}
                                                            </h4>
                                                            <span className="text-[9px] font-black text-slate-300 uppercase">
                                                                {formatIndianDate(activity.date)}
                                                            </span>
                                                        </div>
                                                        <p className="text-sm text-slate-500 font-bold leading-relaxed">{activity.activity}</p>
                                                        <div className="mt-4 flex items-center gap-2">
                                                            <MapPin size={12} className="text-indigo-400" />
                                                            <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">
                                                                {activity.location || "TRANSIT HUB"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="py-16 text-center">
                                                <ShoppingBag className="w-12 h-12 mx-auto text-slate-100 mb-4" />
                                                <h4 className="text-slate-400 font-black text-sm uppercase tracking-widest">Scanning in progress</h4>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
