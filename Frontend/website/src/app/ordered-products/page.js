'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight, Clock, ExternalLink, FileImage, FileText, Info, MapPin, Package, PackageSearch, RefreshCw, RotateCcw, ShoppingBag, Truck, X } from 'lucide-react';
import { useAppContext } from '@/context/context';
import * as api from '@/api';
import { downloadOrderInvoicePdf } from '@/utils/invoice';
import {
    flattenOrderedProducts,
    formatOrderNumber,
    getOrderStatusClasses,
    getOrderStatusMeta,
} from '@/utils/orders';

const formatMoney = (value) =>
    `₹${Number(value || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatIndianDate = (value) => {
    if (!value) return '';
    // Shiprocket format is often "YYYY-MM-DD HH:mm:ss"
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
    const [pageSize] = useState(10);
    const [total, setTotal] = useState(0);
    const [cache, setCache] = useState({});
    const [trackingOrderId, setTrackingOrderId] = useState(null);
    const [trackingData, setTrackingData] = useState(null);
    const [trackingLoading, setTrackingLoading] = useState(false);
    const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds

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

        // Check if cache exists and is still valid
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

                // Store in cache with timestamp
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

    const orderedProducts = useMemo(() => flattenOrderedProducts(orders), [orders]);
    const deliveredCount = orderedProducts.filter((item) => item.isDelivered).length;
    const pendingCount = orderedProducts.length - deliveredCount;

    const handleDownloadInvoice = useCallback((orderId) => {
        const order = orders.find((entry) => String(entry?._id) === String(orderId));
        downloadOrderInvoicePdf(order, { buyer: user });
    }, [orders, user]);

    const buildTrackUrl = useCallback((awb, trackingUrl) => {
        if (!awb) return trackingUrl || 'https://shiprocket.co/tracking';
        const safe = `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
        if (!trackingUrl) return safe;
        if (trackingUrl.includes('track.shiprocket.in')) return safe;
        if (trackingUrl.includes('shiprocket.in/shipment-tracking')) return safe;
        return trackingUrl;
    }, []);

    const openTracking = useCallback((orderId) => {
        setTrackingOrderId(orderId);
        setTrackingLoading(true);
        api.getOrderTracking(orderId)
            .then(setTrackingData)
            .catch(() => setTrackingData(null))
            .finally(() => setTrackingLoading(false));
    }, []);

    const handleAwbClick = useCallback(async (e, awb, trackingUrl, orderId) => {
        e.preventDefault();
        openTracking(orderId);
        try {
            if (navigator?.clipboard?.writeText && awb) {
                await navigator.clipboard.writeText(String(awb));
            }
        } catch {
            // Continue even if clipboard fails
        }
    }, [openTracking]);

    const handleRefresh = useCallback(() => {
        setCache({}); // Clear cache
        loadOrders(page);
    }, [page, loadOrders]);

    useEffect(() => {
        if (!authLoading && !token) {
            window.location.href = "/login";
        }
    }, [authLoading, token]);

    if (authLoading || !token) {
        return (
            <div className="min-h-screen bg-linear-to-b from-teal-50 via-white to-gray-50 px-4 py-8">
                <div className="container mx-auto max-w-6xl space-y-8">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="space-y-3">
                            <div className="h-10 w-24 animate-pulse rounded-2xl bg-white shadow-sm" />
                            <div className="h-4 w-32 animate-pulse rounded bg-teal-100" />
                            <div className="h-10 w-72 animate-pulse rounded bg-slate-200/60" />
                            <div className="h-4 w-96 animate-pulse rounded bg-slate-100" />
                        </div>
                        <div className="h-12 w-32 animate-pulse rounded-2xl bg-white shadow-sm" />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-linear-to-b from-teal-50 via-white to-gray-50">
            <div className="container mx-auto px-4 py-8 max-w-6xl">
                <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-8">
                    <div className="space-y-4">
                        <button
                            type="button"
                            onClick={() => {
                                if (window.history.length > 1) {
                                    window.history.back();
                                } else {
                                    window.location.href = "/profile";
                                }
                            }}
                            className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-teal-300 hover:text-teal-700 shadow-sm transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                        </button>
                        <div className="inline-flex items-center gap-2 rounded-full bg-teal-100 text-teal-800 px-3 py-1 text-sm font-semibold mb-3">
                            <PackageSearch className="w-4 h-4" />
                            Ordered products
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold text-gray-900">Delivery status at a glance</h1>
                        <p className="text-gray-600 mt-2 max-w-2xl">
                            View every product you ordered and quickly see whether it has been delivered or is still on the way.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => loadOrders(page)}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 hover:border-teal-300 hover:text-teal-700 shadow-sm transition-colors"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                    <div className="rounded-3xl bg-white border border-gray-200 shadow-sm p-5">
                        <div className="flex items-center gap-3 text-gray-500 mb-2">
                            <ShoppingBag className="w-5 h-5 text-teal-600" />
                            Total ordered products
                        </div>
                        <p className="text-3xl font-bold text-gray-900">{orderedProducts.length}</p>
                    </div>
                    <div className="rounded-3xl bg-white border border-gray-200 shadow-sm p-5">
                        <div className="flex items-center gap-3 text-gray-500 mb-2">
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            Delivered vs pending
                        </div>
                        <p className="text-3xl font-bold text-gray-900">
                            {deliveredCount} / {pendingCount}
                        </p>
                    </div>
                </div>

                {(loading && orderedProducts.length === 0) ? (
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-48 animate-pulse rounded-[28px] border border-emerald-100 bg-white/60" />
                        ))}
                    </div>
                ) : error ? (
                    <div className="bg-white rounded-3xl border border-rose-100 shadow-sm p-6 text-rose-700">
                        {error}
                    </div>
                ) : orderedProducts.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-8 text-center max-w-xl mx-auto">
                        <div className="w-16 h-16 mx-auto rounded-full bg-gray-100 flex items-center justify-center mb-4">
                            <Truck className="w-8 h-8 text-gray-400" />
                        </div>
                        <h2 className="text-xl font-bold text-gray-900 mb-2">No ordered products yet</h2>
                        <p className="text-gray-600">Once you place an order, the product list and delivery status will appear here.</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {(() => {
                            const totalPages = Math.ceil(total / pageSize) || 1;
                            return totalPages > 1 ? (
                                <div className="flex justify-center mt-8 gap-2">
                                    <button
                                        className="px-4 py-2 rounded border bg-white text-gray-700 disabled:opacity-50"
                                        disabled={page === 1}
                                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    >
                                        Previous
                                    </button>
                                    <span className="px-3 py-2 text-gray-700 font-semibold">Page {page} of {totalPages}</span>
                                    <button
                                        className="px-4 py-2 rounded border bg-white text-gray-700 disabled:opacity-50"
                                        disabled={page === totalPages}
                                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                    >
                                        Next
                                    </button>
                                </div>
                            ) : null;
                        })()}
                        {orderedProducts.map((item) => {
                            const meta = getOrderStatusMeta(item.status);
                            const isDelivered = item.isDelivered;
                            const canViewRefund = String(item.status || '').toUpperCase() === 'CANCELLED';
                            const canReturnOrder = isDelivered && !canViewRefund;
                            const isCancelled = String(item.status || '').toUpperCase() === 'CANCELLED';

                            return (
                                <div
                                    key={item.id}
                                    className="relative overflow-hidden rounded-[28px] border border-emerald-200/80 bg-linear-to-br from-emerald-50 via-teal-50 to-white p-4 md:p-5 shadow-[0_10px_28px_rgba(15,23,42,0.08)]"
                                >
                                    <div className="rounded-2xl border border-slate-300/60 bg-white/85 px-3 py-2 md:absolute md:right-4 md:top-4">
                                        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                                            <span className="text-slate-500">Invoice Downloads:</span>
                                            <button
                                                type="button"
                                                disabled={isCancelled}
                                                onClick={() => handleDownloadInvoice(item.orderId)}
                                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 transition-colors ${isCancelled ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400' : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500 hover:text-teal-700'}`}
                                            >
                                                <FileText className="w-3.5 h-3.5" />
                                                PDF
                                            </button>
                                            <button
                                                type="button"
                                                disabled={true}
                                                title={isCancelled ? "This order has been cancelled, so invoice download is not available." : "JPEG invoice will be available soon"}
                                                className="inline-flex cursor-not-allowed items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-slate-400"
                                            >
                                                <FileImage className="w-3.5 h-3.5" />
                                                JPEG
                                            </button>
                                        </div>
                                        {isCancelled ? (
                                            <p className="mt-2 text-xs font-medium text-amber-700">
                                                This order has been cancelled, so invoice download is not available.
                                            </p>
                                        ) : null}
                                    </div>

                                    <p className="text-lg md:text-xl font-semibold text-slate-800">Ordered Item(s)</p>

                                    <div className="mt-3 flex flex-col gap-4">
                                        <div className="flex gap-3 sm:gap-4">
                                            <div className="min-w-0 flex-1 pr-0 md:pr-52">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-lg md:text-2xl font-bold text-slate-900 truncate">{item.productName}</h2>
                                                    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${isDelivered ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                                                        {item.deliveryLabel}
                                                    </span>
                                                    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getOrderStatusClasses(item.status)}`}>
                                                        {meta.label}
                                                    </span>
                                                </div>

                                                <p className="mt-1 text-sm text-slate-700">
                                                    <span className="font-semibold text-slate-900">#{formatOrderNumber(item.orderId)}</span>{' '}
                                                    <span className="text-slate-400">•</span>{' '}
                                                    {item.orderDate ? formatIndianDate(item.orderDate) : 'Recent order'}
                                                </p>

                                                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                                                    <span>Qty: <span className="font-semibold text-slate-900">{item.quantity}</span></span>
                                                    <span className="text-slate-400">|</span>
                                                    <span>Stage: <span className="font-semibold text-slate-900">{item.progressLabel}</span></span>
                                                    <span className="text-slate-400">|</span>
                                                    <span className="text-xl leading-none font-bold text-slate-900">{formatMoney(item.lineTotal || 0)}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {item.productId ? (
                                                <Link
                                                    href={`/products/${item.productId}`}
                                                    className="inline-flex min-h-10 items-center justify-center rounded-2xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                                                >
                                                    View Details
                                                </Link>
                                            ) : null}

                                            {(item.shiprocketAwb || item.status === 'DISPATCHED') && !isCancelled ? (
                                                <button
                                                    onClick={() => openTracking(item.orderId)}
                                                    className="inline-flex min-h-10 items-center gap-2 rounded-2xl border border-teal-600 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 shadow-sm"
                                                >
                                                    <Truck className="w-4 h-4" />
                                                    Track Order
                                                </button>
                                            ) : null}

                                            {canViewRefund ? (
                                                <Link
                                                    href={`/refund/${encodeURIComponent(item.orderId || '')}?lineItem=${encodeURIComponent(item.id || '')}`}
                                                    className="inline-flex min-h-10 items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-teal-500 hover:text-teal-700"
                                                >
                                                    View Refund
                                                    <ExternalLink className="w-4 h-4" />
                                                </Link>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-400"
                                                >
                                                    View Refund
                                                    <ExternalLink className="w-4 h-4" />
                                                </button>
                                            )}

                                            {canReturnOrder ? (
                                                <Link
                                                    href={`/support?topic=return&orderId=${encodeURIComponent(item.orderId || '')}`}
                                                    className="inline-flex min-h-10 items-center gap-2 rounded-2xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
                                                >
                                                    <RotateCcw className="w-4 h-4" />
                                                    Return Order
                                                </Link>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-2xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-white"
                                                >
                                                    <RotateCcw className="w-4 h-4" />
                                                    Return Order
                                                </button>
                                            )}
                                        </div>

                                        <div className="mt-1 text-sm">
                                            {item.shiprocketAwb ? (
                                                <p className="text-gray-700">
                                                    AWB ID:{' '}
                                                    <a
                                                        href={item.trackingUrl || `https://shiprocket.co/tracking/${encodeURIComponent(item.shiprocketAwb)}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) => handleAwbClick(e, item.shiprocketAwb, item.trackingUrl, item.orderId)}
                                                        className="font-semibold text-teal-700 hover:text-teal-800 underline underline-offset-2"
                                                    >
                                                        {item.shiprocketAwb}
                                                    </a>
                                                </p>
                                            ) : item.shiprocketShipmentId ? (
                                                <p className="text-gray-700">
                                                    Shipment ID: <span className="font-semibold text-gray-900">{item.shiprocketShipmentId}</span>{' '}
                                                    <span className="text-xs text-amber-700">(AWB pending)</span>
                                                </p>
                                            ) : (
                                                <p className="text-gray-500">Tracking ID will appear after dispatch.</p>
                                            )}
                                        </div>
                                        {!canViewRefund ? (
                                            <div className="mt-4">
                                                {(() => {
                                                    const stages = [
                                                        { key: "PLACED", label: "Order Placed", icon: ShoppingBag },
                                                        { key: "CONFIRMED", label: "Confirmed", icon: Check },
                                                        { key: "DISPATCHED", label: "Shipped", icon: Truck },
                                                        { key: "DELIVERED", label: "Delivered", icon: CheckCircle2 }
                                                    ];
                                                    
                                                    const statusMap = {
                                                        "PLACED": 0,
                                                        "CONFIRMED": 1,
                                                        "DISPATCHED": 2,
                                                        "DELIVERED": 3
                                                    };
                                                    
                                                    const currentStatus = String(item.status || "PLACED").toUpperCase();
                                                    const currentStageIndex = statusMap[currentStatus] || 0;
                                                    
                                                    return (
                                                        <div className="space-y-3">
                                                            <div className="flex items-center gap-2">
                                                                 {stages.map((stage, index) => {
                                                                    const IconComponent = stage.icon;
                                                                    const isCompleted = index <= currentStageIndex;
                                                                    return (
                                                                        <div key={stage.key} className="flex-1 flex items-center">
                                                                            <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                                                                                isCompleted
                                                                                    ? "bg-teal-500 text-white"
                                                                                    : "bg-gray-200 text-gray-400"
                                                                            }`}>
                                                                                <IconComponent size={18} />
                                                                            </div>
                                                                            
                                                                            {index < stages.length - 1 && (
                                                                                <div className={`flex-1 h-1 mx-1 rounded transition-colors ${
                                                                                    index < currentStageIndex
                                                                                        ? "bg-teal-500"
                                                                                        : "bg-gray-200"
                                                                                }`}></div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                            
                                                            <div className="flex justify-between text-xs font-medium">
                                                                {stages.map((stage) => (
                                                                    <span key={stage.key} className={`text-center flex-1 ${
                                                                        statusMap[currentStatus] >= statusMap[stage.key]
                                                                            ? "text-teal-700"
                                                                            : "text-gray-400"
                                                                    }`}>
                                                                        {stage.label}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        ) : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Tracking Modal */}
            {trackingOrderId && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
                    <div className="bg-white rounded-[40px] w-full max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300">
                        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center">
                                    <Truck className="text-teal-600 w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-bold text-gray-900">Track Order</h3>
                                    <p className="text-xs text-gray-500 font-medium">Real-time shipment updates</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setTrackingOrderId(null)}
                                className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 max-h-[70vh] overflow-y-auto">
                            {trackingLoading ? (
                                <div className="py-20 flex flex-col items-center gap-4">
                                    <div className="w-12 h-12 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin" />
                                    <p className="text-gray-500 font-medium animate-pulse">Fetching live tracking data...</p>
                                </div>
                            ) : (
                                <div className="space-y-8">
                                    {trackingData?.order && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 rounded-3xl p-6 border border-gray-100">
                                            <div className="space-y-4">
                                                <div>
                                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">AWB Number</p>
                                                    <p className="text-base font-black text-gray-900">{trackingData.order.trackingNumber || "Pending"}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Expected Delivery</p>
                                                    <div className="flex items-center gap-2">
                                                        <Calendar className="w-4 h-4 text-teal-600" />
                                                        <p className="text-base font-black text-gray-900">
                                                            {trackingData.order.edd 
                                                                ? new Date(trackingData.order.edd).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                                                : trackingData.order.shiprocketEstimatedDeliveryDays 
                                                                    ? `${trackingData.order.shiprocketEstimatedDeliveryDays} Days` 
                                                                    : "Processing..."}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="space-y-4 md:text-right">
                                                <div>
                                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Courier Partner</p>
                                                    <p className="text-base font-black text-gray-900">{trackingData.order.shiprocketCourierName || "Shiprocket"}</p>
                                                </div>
                                                {trackingData.order.trackingUrl && (
                                                    <a 
                                                        href={trackingData.order.trackingUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-2 text-teal-700 font-bold text-sm hover:underline"
                                                    >
                                                        Official Tracking Page
                                                        <ExternalLink size={14} />
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-8 pl-4">
                                        {(trackingData?.tracking?.tracking_data?.shipment_track_activities || []).length > 0 ? (
                                            trackingData.tracking.tracking_data.shipment_track_activities.map((activity, idx) => (
                                                <div key={idx} className="relative flex gap-8">
                                                    {idx < trackingData.tracking.tracking_data.shipment_track_activities.length - 1 && (
                                                        <div className="absolute left-[7px] top-[24px] bottom-[-32px] w-[2px] bg-gray-100" />
                                                    )}
                                                    
                                                    <div className={`shrink-0 w-4 h-4 rounded-full mt-1.5 z-10 border-2 ${
                                                        idx === 0 
                                                            ? "bg-teal-600 border-teal-100 shadow-[0_0_0_4px_rgba(13,148,136,0.1)]" 
                                                            : "bg-white border-gray-300"
                                                    }`} />

                                                    <div className="flex-1 pb-2">
                                                        <div className="flex justify-between items-start mb-1">
                                                            <h4 className={`font-black text-base ${idx === 0 ? "text-gray-900" : "text-gray-600"}`}>
                                                                {activity.status}
                                                            </h4>
                                                            <span className="text-[10px] font-bold text-gray-400 uppercase bg-gray-50 px-2.5 py-1 rounded-full border border-gray-100 shadow-xs">
                                                                {formatIndianDate(activity.date)}
                                                            </span>
                                                        </div>
                                                        <p className="text-sm text-gray-500 font-medium leading-relaxed">{activity.activity}</p>
                                                        <div className="mt-3 flex items-center gap-1.5">
                                                            <MapPin size={12} className="text-gray-400" />
                                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                                                                {(() => {
                                                                    const status = (activity.status || "").toLowerCase();
                                                                    const isCancelled = status.includes("cancel") || status.includes("returned") || status.includes("rto");
                                                                    return (
                                                                        <span className={isCancelled ? "text-rose-600 font-black" : "text-gray-400 font-black"}>
                                                                            {isCancelled ? "CANCELLED" : (activity.location && activity.location !== "NA" ? activity.location : "ON THE WAY")}
                                                                        </span>
                                                                    );
                                                                })()}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="py-12 flex flex-col items-center text-center px-10 bg-teal-50/30 rounded-[32px] border border-teal-50">
                                                <div className="w-16 h-16 rounded-3xl bg-teal-100 flex items-center justify-center mb-4 text-teal-600">
                                                    <Info size={32} />
                                                </div>
                                                <h4 className="text-lg font-bold text-teal-900 mb-2">Transit Updates Pending</h4>
                                                <p className="text-sm text-teal-700/70 leading-relaxed font-medium">
                                                    Detailed journey scans will appear here once the courier partner processes your package at the initial hub.
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-6 bg-gray-50 border-t border-gray-100">
                            <p className="text-[11px] text-gray-400 font-medium text-center italic">
                                Live data synchronized via Shiprocket API. Timestamps are in IST.
                            </p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}