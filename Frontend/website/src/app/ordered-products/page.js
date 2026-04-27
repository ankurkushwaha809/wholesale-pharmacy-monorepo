'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, CheckCircle2, ExternalLink, FileImage, FileText, Package, PackageSearch, RefreshCw, RotateCcw, ShoppingBag, Truck } from 'lucide-react';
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
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '';
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = String(dt.getFullYear());
    return `${day}/${month}/${year}`;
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

    const handleAwbClick = useCallback(async (e, awb, trackingUrl) => {
        e.preventDefault();
        const finalUrl = buildTrackUrl(awb, trackingUrl);
        try {
            if (navigator?.clipboard?.writeText && awb) {
                await navigator.clipboard.writeText(String(awb));
            }
        } catch {
            // Continue with redirect even if clipboard permission is blocked.
        }
        window.open(finalUrl, '_blank', 'noopener,noreferrer');
    }, [buildTrackUrl]);

    const handleRefresh = useCallback(() => {
        setCache({}); // Clear cache
        loadOrders(page);
    }, [page, loadOrders]);

    if (authLoading) {
        return (
            <div className="min-h-screen bg-linear-to-b from-teal-50 via-white to-gray-50 px-4 py-8">
                <div className="container mx-auto max-w-6xl space-y-8">
                    {/* Header Skeleton */}
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="space-y-3">
                            <div className="h-10 w-24 animate-pulse rounded-2xl bg-white shadow-sm" />
                            <div className="h-4 w-32 animate-pulse rounded bg-teal-100" />
                            <div className="h-10 w-72 animate-pulse rounded bg-slate-200/60" />
                            <div className="h-4 w-96 animate-pulse rounded bg-slate-100" />
                        </div>
                        <div className="h-12 w-32 animate-pulse rounded-2xl bg-white shadow-sm" />
                    </div>

                    {/* Stats Skeleton */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="h-28 animate-pulse rounded-3xl border border-gray-200 bg-white shadow-sm" />
                        <div className="h-28 animate-pulse rounded-3xl border border-gray-200 bg-white shadow-sm" />
                    </div>

                    {/* Items Skeleton */}
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-48 animate-pulse rounded-[28px] border border-emerald-100 bg-white shadow-sm" />
                        ))}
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

                {!token ? (
                    <div className="bg-white rounded-3xl border border-gray-200 shadow-sm p-8 text-center max-w-xl mx-auto">
                        <div className="w-16 h-16 mx-auto rounded-full bg-teal-100 flex items-center justify-center mb-4">
                            <ShoppingBag className="w-8 h-8 text-teal-700" />
                        </div>
                        <h2 className="text-xl font-bold text-gray-900 mb-2">Login required</h2>
                        <p className="text-gray-600 mb-6">Sign in to see your ordered product list and delivery status.</p>
                        <Link
                            href="/login"
                            className="inline-flex items-center gap-2 rounded-2xl bg-teal-700 px-5 py-3 text-white font-semibold hover:bg-teal-800 transition-colors"
                        >
                            Login
                        </Link>
                    </div>
                ) : (loading && orderedProducts.length === 0) ? (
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
                                                {/* Pagination UI */}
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
                            const productInitial = String(item.productName || 'P').slice(0, 1).toUpperCase();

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
                                                    className="inline-flex min-h-10 cursor-not-allowed items-center gap-2 rounded-2xl bg-slate-300 px-4 py-2.5 text-sm font-semibold text-white"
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
                                                            onClick={(e) => handleAwbClick(e, item.shiprocketAwb, item.trackingUrl)}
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
                                                // Order Status Progress Bar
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
                                                                {/* Progress Bar */}
                                                                <div className="flex items-center gap-2">
                                                                    {stages.map((stage, index) => {
                                                                        const IconComponent = stage.icon;
                                                                        const isCompleted = index <= currentStageIndex;
                                                                        return (
                                                                            <div key={stage.key} className="flex-1 flex items-center">
                                                                                {/* Circle with Icon */}
                                                                                <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                                                                                    isCompleted
                                                                                        ? "bg-teal-500 text-white"
                                                                                        : "bg-gray-200 text-gray-400"
                                                                                }`}>
                                                                                    <IconComponent size={18} />
                                                                                </div>
                                                                                
                                                                                {/* Connector Line */}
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
                                                                
                                                                {/* Labels */}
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
        </div>
    );
}