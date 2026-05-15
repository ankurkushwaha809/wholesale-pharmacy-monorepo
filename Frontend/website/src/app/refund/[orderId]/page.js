'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, Banknote, CalendarDays, CircleCheckBig, CircleDotDashed, Clock3, CreditCard, Headset, Loader2, ReceiptText, AlertCircle, CheckCircle2, Check, Wallet } from 'lucide-react';
import * as api from '@/api';
import { flattenOrderedProducts, formatOrderNumber } from '@/utils/orders';

const formatMoney = (value) =>
    `₹${Number(value || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatIndianDate = (value) => {
    if (!value) return '-';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '-';
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = String(dt.getFullYear());
    return `${day}/${month}/${year}`;
};

const formatIndianDateTime = (value) => {
    if (!value) return '-';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '-';
    const options = {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    };
    return dt.toLocaleDateString('en-IN', options);
};

function getRefundStatusInfo(status, gatewayStatus, creditStatus, creditedAt, order, refundAmount) {
    const normalized = String(status || 'pending').toLowerCase();
    const normalizedGateway = String(gatewayStatus || '').toLowerCase();
    const normalizedCredit = String(creditStatus || 'none').toLowerCase();

    if (normalized === 'failed') {
        return {
            title: 'Refund Unsuccessful',
            message: 'Your refund could not be processed automatically. Our support team is investigating the issue.',
            icon: AlertCircle,
            color: 'red',
            statusLabel: 'Failed',
            showSupport: true,
        };
    }

    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    // Calculate cumulative refund pools for display
    const totalBank = Number(order?.razorpayAmount || 0);
    const totalWallet = Number(order?.walletAmount || 0);
    const totalPaid = totalBank + totalWallet;
    
    const alreadyBankRefunded = Number(order?.razorpayAmountRefunded || 0);
    const alreadyWalletRefunded = Number(order?.walletAmountRefunded || 0);
    
    const walletAmt = Number(order?.walletAmount || 0);
    const bankAmt = Number(order?.razorpayAmount || 0);
    const isWalletOnly = walletAmt > 0 && bankAmt === 0;
    const isSplit = walletAmt > 0 && bankAmt > 0;

    // ——— Wallet-only credited ———
    if (isWalletOnly && walletDone) {
        return {
            title: 'Wallet Refund Successful',
            message: `₹${Number(refundAmount || 0).toFixed(2)} has been credited back to your Kure Medi wallet.`,
            icon: CheckCircle2,
            color: 'emerald',
            statusLabel: 'Wallet Credited',
        };
    }

    // â”€â”€ Generic success (Split or Bank) â”€â”€
    if (walletDone || normalizedCredit === 'credited' || normalizedGateway === 'processed') {
        return {
            title: 'Refund Successful',
            message: `₹${Number(refundAmount || 0).toFixed(2)} has been processed. Check distribution details below.`,
            icon: CheckCircle2,
            color: 'emerald',
            statusLabel: 'Completed',
        };
    }

    // â”€â”€ Bank portion actually credited â”€â”€
    if (normalizedCredit === 'credited') {
        return {
            title: 'Refund Successful',
            message: isSplit 
                ? 'Both your Wallet and Bank portions have been successfully refunded.'
                : 'Your refund has been successfully credited to your bank account.',
            icon: CheckCircle2,
            color: 'emerald',
            statusLabel: 'Credited to Bank',
        };
    }

    if (normalized === 'completed' || normalizedCredit === 'credited' || normalizedGateway === 'processed' || normalizedCredit === 'pending_credit') {
        return {
            title: isWalletOnly ? 'Refund Completed' : 'Refund Processed',
            message: isWalletOnly 
                ? 'Your refund has been successfully credited to your KureMedi wallet and is available for immediate use.'
                : 'Your refund has been processed from our end. It may take 5-7 business days for the amount to reflect in your bank statement.',
            icon: CircleCheckBig,
            color: 'emerald',
            statusLabel: 'Completed',
        };
    }

    if (normalized === 'processing' || normalized === 'pending') {
        return {
            title: isWalletOnly ? 'Wallet Refund In Progress' : 'Refund Processing',
            message: isWalletOnly 
                ? 'Your refund is being credited back to your KureMedi wallet. This usually completes instantly.'
                : 'We have received your refund request. Please allow 5-7 business days for the funds to reach your original payment source.',
            icon: Clock3,
            color: 'blue',
            statusLabel: 'Processing',
        };
    }

    return {
        title: 'Refund Initiated',
        message: 'Your refund request has been received and is currently under review. Gateway settlements typically take up to 7 business days.',
        icon: Clock3,
        color: 'amber',
        statusLabel: 'Initiated',
    };
}



export default function RefundPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const orderId = String(params?.orderId || '').trim();
    const lineItemId = String(searchParams?.get('lineItem') || '').trim();
    // Detect if user just cancelled an order (e.g., ?justCancelled=1)
    const justCancelled = searchParams?.get('justCancelled') === '1';

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;

        const loadOrder = async () => {
            if (!orderId) {
                setError('Missing order ID.');
                setLoading(false);
                return;
            }

            setLoading(true);
            setError('');

            try {
                // First attempt: Get order details directly via tracking API
                const data = await api.getOrderTracking(orderId);
                if (data?.order && !cancelled) {
                    setOrder(data.order);
                    return;
                }

                // Fallback: Scan (keep this just in case, but optimized)
                let foundOrder = null;
                let skip = 0;
                const limit = 50;
                let total = 1; // Start with 1 to enter loop

                while (!foundOrder && skip < 500) {
                    const payload = await api.getMyOrders({ limit, skip });
                    const orders = Array.isArray(payload) ? payload : (payload?.orders || []);
                    total = payload?.total || orders.length || 0;

                    foundOrder = orders.find((entry) => String(entry?._id || '') === orderId) || null;
                    if (foundOrder || !orders.length || skip + limit >= total) break;
                    skip += limit;
                }

                if (!foundOrder) {
                    throw new Error('Refund details not found for this order.');
                }

                if (!cancelled) {
                    setOrder(foundOrder);
                }
            } catch (loadError) {
                if (!cancelled) {
                    setError(loadError?.message || 'Unable to load refund details right now.');
                    setOrder(null);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        loadOrder();

        return () => {
            cancelled = true;
        };
    }, [orderId]);

    const selectedItem = useMemo(() => {
        if (!order) return null;
        const list = flattenOrderedProducts([order]);
        if (lineItemId) {
            const exact = list.find((item) => String(item.productId) === lineItemId || String(item.id) === lineItemId);
            if (exact) return exact;
        }
        // If no lineItemId, but some items are cancelled, pick the first cancelled one for naming
        const cancelled = list.find(item => item.isCancelled);
        if (cancelled) return cancelled;

        return list[0] || null;
    }, [lineItemId, order]);

    const refundStatus = String(selectedItem?.refundStatus || order?.refundStatus || 'pending').toLowerCase();
    const refundGatewayStatus = String(selectedItem?.refundGatewayStatus || order?.refundGatewayStatus || '').toLowerCase();
    const refundCreditStatus = String(selectedItem?.refundCreditStatus || order?.refundCreditStatus || 'none').toLowerCase();

    const cancelledItems = (order?.items || []).filter(i => i.isCancelled);
    const totalCancelledAmount = cancelledItems.reduce((sum, i) => sum + (Number(i.lineTotal || 0)), 0);

    // For split orders, show total (wallet + UPI); otherwise use gateway amount
    let refundAmount = 0;
    if (lineItemId) {
        refundAmount = Number(selectedItem?.lineTotal || 0);
    } else if (order?.status === 'CANCELLED') {
        const walletAmount = Number(order?.walletAmount || 0);
        const razorpayAmount = Number(order?.razorpayAmount || 0);
        const isRazorpayRefund = String(order?.refundId || "").startsWith("rfnd_") || razorpayAmount > 0;
        const isSplit = walletAmount > 0 && isRazorpayRefund;
        refundAmount = isSplit ? (walletAmount + razorpayAmount) : (Number(order?.payableAmount || 0));
    } else {
        refundAmount = totalCancelledAmount;
    }

    const statusInfo = getRefundStatusInfo(refundStatus, refundGatewayStatus, refundCreditStatus, selectedItem?.refundCreditedAt || order?.refundCreditedAt, order, refundAmount);
    const StatusIcon = statusInfo.icon;
    
    const walletAmount = Number(order?.walletAmount || 0);
    const razorpayAmount = Number(order?.razorpayAmount || 0);
    const refundId = selectedItem?.refundId || order?.refundId || "";
    
    let refundWalletAmount = Number(selectedItem?.refundWalletAmount || order?.refundWalletAmount || 0);
    let refundGatewayAmount = Number(selectedItem?.refundGatewayAmount || order?.refundGatewayAmount || 0);

    // Fallback for older orders: Calculate pro-rata if fields are missing but original order was split
    if (refundWalletAmount === 0 && refundGatewayAmount === 0 && refundAmount > 0) {
        const initialWallet = Number(order?.walletAmount || 0);
        const initialRazorpay = Number(order?.razorpayAmount || 0);
        const originalPayable = initialWallet + initialRazorpay;

        if (originalPayable > 0) {
            const bankRatio = initialRazorpay / originalPayable;
            refundGatewayAmount = Number((refundAmount * bankRatio).toFixed(2));
            refundWalletAmount = Number((refundAmount - refundGatewayAmount).toFixed(2));
        }
    }

    const isRazorpayRefund = String(refundId).startsWith("rfnd_") || (refundGatewayAmount > 0);
    const isWalletDone = order?.walletRefunded || String(refundId).startsWith("WALLET-") || refundWalletAmount > 0;
    
    const isWalletOnly = refundWalletAmount > 0 && refundGatewayAmount === 0;
    
    const refundMethod = isWalletOnly
        ? 'Kure Medi Wallet'
        : (refundWalletAmount > 0 && refundGatewayAmount > 0)
            ? 'Wallet + UPI (Split)'
            : 'UPI (Bank Account)';

    // Robust isSplit detection: Use calculated amounts OR the determined method string
    const isSplit = (refundWalletAmount > 0 && refundGatewayAmount > 0) || refundMethod.includes('(Split)');

    const expectedCredit = isWalletOnly
        ? 'Instant (Wallet)'
        : isSplit
            ? 'Wallet: Instant | UPI: 5-7 working days'
            : 'Within 5-7 working days';
    
    const processedOn =
        selectedItem?.refundCreditedAt ||
        order?.refundCreditedAt ||
        selectedItem?.refundGatewayUpdatedAt ||
        order?.refundGatewayUpdatedAt ||
        selectedItem?.refundTime ||
        order?.refundTime ||
        null;
    
    const refundInitiatedOn =
        selectedItem?.refundRequestedAt ||
        order?.refundRequestedAt ||
        order?.updatedAt ||
        order?.createdAt ||
        null;


    const paymentId = order?.razorpayPaymentId || "N/A";
    const rrn = order?.bankRRN || order?.razorpayRRN || '-';
    
    // Live data from backend sync
    const razorpayData = order?.razorpayRefund || null;

    const timeline = [

        {
            key: 'initiated',
            label: 'Refund Initiated',
            date: razorpayData?.raw?.created_at 
                ? formatIndianDateTime(new Date(Number(razorpayData.raw.created_at) * 1000))
                : formatIndianDateTime(refundInitiatedOn),
            done: true,
        },
        {
            key: 'processing',
            label: 'Refund Verified & Processed',
            date: 'Verification completed and moved to gateway',
            done: refundGatewayStatus === 'processed' || refundStatus === 'processing' || refundStatus === 'completed' || refundCreditStatus === 'pending_credit' || refundCreditStatus === 'credited',
            hidden: isWalletOnly,
        },
        {
            key: 'wallet',
            label: 'Wallet Refund Credited',
            date: isWalletDone ? 'Successfully credited to your wallet' : 'Awaiting wallet credit sync',
            done: isWalletDone,
            hidden: !isWalletOnly && !isSplit,
        },
        {
            key: 'gateway',
            label: 'Money Sent to Your Bank',
            date: razorpayData?.raw?.processed_at || refundGatewayStatus === 'processed'
                ? `Money sent to your bank. Banks usually take 5-7 working days to credit your account. Expected by ${order?.refundEstimatedCompletionDate ? formatIndianDateTime(order.refundEstimatedCompletionDate).split(',')[0] : '5-7 days'}.`
                : 'Usually takes 3-5 working days to process',
            done: refundGatewayStatus === 'processed' || refundCreditStatus === 'pending_credit' || refundCreditStatus === 'credited',
            hidden: isWalletOnly,
        },
        {
            key: 'credited',
            label: isSplit ? 'Amount Credited to Bank' : 'Amount Credited',
            done: refundCreditStatus === 'credited',
            date: refundCreditStatus === 'credited'
                ? (order?.refundCreditedAt ? formatIndianDateTime(order.refundCreditedAt) : 'Credited')
                : (refundGatewayStatus === 'processed' 
                    ? `Expected by ${order?.refundEstimatedCompletionDate ? formatIndianDateTime(order.refundEstimatedCompletionDate).split(',')[0] : '5-7 working days'}`
                    : 'Within 5-7 working days after processing'),
            hidden: isWalletOnly,
        },
    ].filter(step => !step.hidden);



    // Add section labels for split orders
    const walletStep = isSplit ? { key: '__wallet_section', isSection: true, label: 'ðŸ’œ Wallet Refund' } : null;
    const bankStep = isSplit ? { key: '__bank_section', isSection: true, label: 'ðŸ¦ Bank Account Transfer' } : null;

    const colorClass = {
        emerald: 'text-emerald-600',
        blue: 'text-blue-600',
        amber: 'text-amber-600',
        red: 'text-red-600',
    }[statusInfo.color] || 'text-slate-600';

    const bgColorClass = {
        emerald: 'bg-emerald-50 border-emerald-200',
        blue: 'bg-blue-50 border-blue-200',
        amber: 'bg-amber-50 border-amber-200',
        red: 'bg-red-50 border-red-200',
    }[statusInfo.color] || 'bg-slate-50 border-slate-200';

    return (
        <main className={`min-h-screen bg-linear-to-b from-emerald-50 via-white to-slate-100 px-4 py-8 ${refundStatus === 'failed' ? 'bg-rose-50' : ''}`}>
            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-6 flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => window.history.back()}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:border-teal-500 hover:text-teal-700"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </button>
                    <p className="text-sm font-semibold text-gray-600">Refund Page: {refundId}</p>
                </div>

                {/* Show confirmation if just cancelled */}
                {justCancelled && (
                    <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-900 shadow">
                        <h2 className="text-xl font-bold mb-1 flex items-center gap-2">
                            <CircleCheckBig className="inline-block w-6 h-6 text-emerald-600" />
                            Your order has been cancelled successfully.
                        </h2>
                        <p className="text-base mt-1">Your refund has been initiated and will be processed shortly.</p>
                    </div>
                )}

                {loading ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-700" />
                        <p className="mt-3 text-slate-600">Loading refund details...</p>
                    </div>
                ) : error ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
                        <p className="font-semibold">Unable to open refund page</p>
                        <p className="mt-1 text-sm">{error}</p>
                    </div>
                ) : (
                    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-md">
                        {/* Header with Status */}
                        <div className={`border-b border-gray-200 px-6 py-6 ${bgColorClass} ${refundStatus === 'failed' ? 'bg-rose-100 border-rose-200' : ''}`}>
                            <div className="flex items-start gap-3 mb-3">
                                <StatusIcon className={`h-6 w-6 ${colorClass} shrink-0`} />
                                <div>

                                    <h1 className="text-3xl font-bold text-gray-900">{statusInfo.title}</h1>
                                    <div className="mt-2 text-sm text-gray-700">{statusInfo.message}</div>
                                    {statusInfo.showSupport && (
                                        <Link
                                            href="/support?topic=refund"
                                            className="inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 shadow"
                                        >
                                            <Headset className="w-4 h-4" />
                                            Contact Support
                                        </Link>
                                    )}
                                </div>
                            </div>
                            <p className="text-sm text-gray-600">
                                Order #{formatOrderNumber(order?._id)} {selectedItem?.productName ? `| ${selectedItem.productName}` : ''}
                            </p>
                        </div>

                        <div className="space-y-4 px-6 py-6">
                            {/* Key Details Card */}
                            <div className="rounded-xl border border-gray-200 bg-gray-50 p-5 space-y-4">
                                <div className="grid gap-4 sm:grid-cols-2">                                    {/* Refund Amount */}
                                    <div className="flex items-start gap-3">
                                        <Banknote className="h-5 w-5 text-gray-500 mt-0.5 shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-gray-600">Refund Amount</p>
                                            <div className="flex flex-col mt-1">
                                                <p className="text-lg font-bold text-gray-900">{formatMoney(refundAmount)}</p>
                                                {refundWalletAmount > 0 && refundGatewayAmount > 0 && (
                                                    <p className="text-[11px] font-bold text-slate-400">
                                                        ({formatMoney(refundWalletAmount)} Wallet + {formatMoney(refundGatewayAmount)} Bank)
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>
 
                                     {/* Refund Method */}
                                     <div className="flex items-start gap-3">
                                         <CreditCard className="h-5 w-5 text-gray-500 mt-0.5 shrink-0" />
                                         <div className="flex-1 min-w-0">
                                             <p className="text-sm text-gray-600">Refund Method</p>
                                             <div className="flex flex-col mt-1">
                                                <p className="font-bold text-gray-900 leading-tight">{refundMethod}</p>
                                                <div className="flex flex-col gap-0.5 mt-1">
                                                    {refundWalletAmount > 0 && (
                                                        <span className="text-[10px] font-bold text-purple-600 flex items-center gap-1">
                                                            💜 Wallet: {formatMoney(refundWalletAmount)}
                                                        </span>
                                                    )}
                                                    {refundGatewayAmount > 0 && (
                                                        <span className="text-[10px] font-bold text-teal-600 flex items-center gap-1">
                                                            🏦 Bank: {formatMoney(refundGatewayAmount)}
                                                        </span>
                                                    )}
                                                </div>
                                             </div>
                                         </div>
                                     </div>


                                    {/* Processed On */}
                                    <div className="flex items-start gap-3">
                                        <CalendarDays className="h-5 w-5 text-gray-500 mt-0.5 shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-gray-600">Processed On</p>
                                            <p className="font-semibold text-gray-900 mt-1">{formatIndianDate(processedOn) || 'Pending'}</p>
                                        </div>
                                    </div>

                                    {/* Expected Credit */}
                                    <div className="flex items-start gap-3">
                                        <Clock3 className="h-5 w-5 text-gray-500 mt-0.5 shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm text-gray-600">Expected Credit</p>
                                            <p className="font-semibold text-gray-900 mt-1">{expectedCredit}</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Mobile App Style Destination Details */}
                                {(order?.razorpayBank || order?.razorpayVpa) && (
                                    <div className="mt-4 pt-4 border-t border-gray-200">
                                        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">Refund Destination Details</p>
                                        <div className="grid gap-4 sm:grid-cols-2">
                                            {order?.razorpayBank && (
                                                <div className="flex items-center gap-2">
                                                    <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                                                        <Banknote size={16} />
                                                    </div>
                                                    <div>
                                                        <p className="text-[10px] text-gray-500 font-bold uppercase">Bank Name</p>
                                                        <p className="text-sm font-bold text-gray-900">{order.razorpayBank}</p>
                                                    </div>
                                                </div>
                                            )}
                                            {order?.razorpayVpa && (
                                                <div className="flex items-center gap-2">
                                                    <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
                                                        <CreditCard size={16} />
                                                    </div>
                                                    <div>
                                                        <p className="text-[10px] text-gray-500 font-bold uppercase">UPI ID / VPA</p>
                                                        <p className="text-sm font-bold text-gray-900 font-mono">{order.razorpayVpa}</p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Additional Details */}
                            <div className="grid gap-4 sm:grid-cols-2 text-sm">
                                <div className="border border-gray-200 rounded-lg p-4 bg-white shadow-xs">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Order ID</p>
                                    <p className="font-mono text-xs text-gray-900 break-all">#{order?.orderId || formatOrderNumber(order?._id)}</p>
                                </div>
                                <div className="border border-gray-200 rounded-lg p-4 bg-white shadow-xs">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Gateway Payment ID</p>
                                    <p className="font-mono text-xs text-gray-900 break-all">{isWalletOnly ? 'N/A' : paymentId}</p>
                                </div>
                                <div className="border border-gray-200 rounded-lg p-4 bg-white shadow-xs">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Refund ID</p>
                                    <p className="font-mono text-xs text-gray-900 break-all">{refundId}</p>
                                </div>
                                <div className="border border-gray-200 rounded-lg p-4 bg-white shadow-xs">
                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Bank RRN</p>
                                    <p className="font-mono text-xs text-emerald-600 font-bold break-all">{isWalletOnly ? '-' : rrn}</p>
                                </div>
                            </div>


                            {/* Reference ID / Wallet Refund ID Box */}
                            <div className={`rounded-xl border px-5 py-4 ${isWalletOnly ? 'border-purple-200 bg-purple-50' : 'border-emerald-200 bg-emerald-50'}`}>
                                <div className="flex items-center gap-3">
                                    <ReceiptText className={`h-5 w-5 shrink-0 ${isWalletOnly ? 'text-purple-600' : 'text-emerald-600'}`} />
                                    <div className="flex-1">
                                        <p className={`text-sm font-semibold ${isWalletOnly ? 'text-purple-900' : 'text-emerald-900'}`}>
                                            {isWalletOnly ? 'Wallet Refund ID' : 'Reference ID'}
                                        </p>
                                        <p className={`font-mono text-sm mt-1 ${isWalletOnly ? 'text-purple-800' : 'text-emerald-800'}`}>{refundId}</p>
                                    </div>
                                </div>
                            </div>


                            {/* ── Refund Distribution Summary ── */}
                            {(refundWalletAmount > 0 || refundGatewayAmount > 0) && (
                                <div className="rounded-xl border border-gray-200 overflow-hidden">
                                    <div className="px-5 py-3 bg-gray-50 border-b border-gray-200">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">Refund Distribution</p>
                                    </div>
                                    <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                                        {/* Wallet Column */}
                                        <div className="px-5 py-4 flex items-center gap-4">
                                            <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                                                <span className="text-lg">💜</span>
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">Wallet Refund</p>
                                                <p className="text-xl font-black text-gray-900 mt-0.5">
                                                    {formatMoney(Number(order?.walletAmountRefunded || refundWalletAmount))}
                                                </p>
                                                <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                                                    of {formatMoney(Number(order?.walletAmount || 0))} wallet paid
                                                </p>
                                                {Number(order?.walletAmountRefunded || refundWalletAmount) > 0 ? (
                                                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-black uppercase tracking-wider">✓ Credited to wallet</span>
                                                ) : (
                                                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9px] font-black uppercase tracking-wider">Pending</span>
                                                )}
                                            </div>
                                        </div>
                                        {/* Bank Column */}
                                        <div className="px-5 py-4 flex items-center gap-4">
                                            <div className="h-10 w-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
                                                <span className="text-lg">🏦</span>
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-teal-600">Bank Refund (UPI)</p>
                                                <p className="text-xl font-black text-gray-900 mt-0.5">
                                                    {formatMoney(Number(order?.razorpayAmountRefunded || refundGatewayAmount))}
                                                </p>
                                                <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                                                    of {formatMoney(Number(order?.razorpayAmount || 0))} bank paid
                                                </p>
                                                {(() => {
                                                    const creditSt = String(order?.refundCreditStatus || '').toLowerCase();
                                                    const gatewaySt = String(order?.refundGatewayStatus || '').toLowerCase();
                                                    const bankRefunded = Number(order?.razorpayAmountRefunded || refundGatewayAmount);
                                                    if (creditSt === 'credited') return <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-black uppercase tracking-wider">✓ Credited to Bank</span>;
                                                    if (creditSt === 'pending_credit' || gatewaySt === 'processed') return <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[9px] font-black uppercase tracking-wider">⏳ Pending Bank Credit (5-7 days)</span>;
                                                    if (bankRefunded > 0) return <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black uppercase tracking-wider">🔄 Processing by Gateway</span>;
                                                    if (Number(order?.razorpayAmount || 0) === 0) return <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9px] font-black uppercase tracking-wider">No Bank Portion</span>;
                                                    return <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9px] font-black uppercase tracking-wider">Pending</span>;
                                                })()}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── Cancelled Items History ── */}
                            {cancelledItems.length > 0 && (
                                <div className="rounded-xl border border-gray-200 overflow-hidden">
                                    <div className="px-5 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">Cancelled Items Refund History</p>
                                        <span className="text-xs font-bold text-gray-400">{cancelledItems.length} item{cancelledItems.length > 1 ? 's' : ''} cancelled</span>
                                    </div>
                                    <div className="divide-y divide-gray-100">
                                        {cancelledItems.map((item, idx) => {
                                            const itemTotal = Number(item.lineTotal || (Number(item.price || 0) * Number(item.quantity || 1)));
                                            // IMPROVED: Follow Bank-First Priority for estimation if explicit data is missing
                                            let displayBank = Number(item.razorpayAmountRefunded || 0);
                                            let displayWallet = Number(item.walletAmountRefunded || 0);
                                            
                                            if (displayBank === 0 && displayWallet === 0 && itemTotal > 0) {
                                                // If we have to estimate for old items, use the Bank-First logic
                                                // We'll show it as "Allocated from Pool" or use a more accurate estimation
                                                const totalBankPool = Number(order?.razorpayAmount || 0);
                                                const totalWalletPool = Number(order?.walletAmount || 0);
                                                
                                                if (totalBankPool > 0 && totalWalletPool === 0) {
                                                    displayBank = itemTotal;
                                                } else if (totalWalletPool > 0 && totalBankPool === 0) {
                                                    displayWallet = itemTotal;
                                                } else {
                                                    // For split, if we don't know the sequence, we show the actual balance 
                                                    // but for UI clarity, pro-rata was misleading. 
                                                    // Let's use the explicit backend fields which we now save.
                                                    displayBank = Number(item.razorpayAmountRefunded || 0);
                                                    displayWallet = Number(item.walletAmountRefunded || 0);
                                                }
                                            }

                                            const totalPaid = (Number(order?.walletAmount || 0) + Number(order?.razorpayAmount || 0));

                                            return (
                                                <div key={idx} className="px-5 py-4 flex items-start gap-4">
                                                    <div className="h-8 w-8 rounded-lg bg-red-100 flex items-center justify-center shrink-0 mt-0.5">
                                                        <span className="text-sm">📦</span>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div>
                                                                <p className="text-sm font-bold text-gray-900 truncate">{item.productName || item.name || 'Product'}</p>
                                                                <p className="text-[10px] text-gray-400 font-medium">Qty: {item.quantity || 1} · ₹{Number(item.price || 0).toFixed(2)} each</p>
                                                            </div>
                                                            <p className="text-sm font-black text-gray-900 shrink-0">{formatMoney(itemTotal)}</p>
                                                        </div>
                                                        {totalPaid > 0 && (
                                                            <div className="mt-3">
                                                                <div className="flex gap-3 flex-wrap mb-3">
                                                                    {displayWallet > 0 && (
                                                                        <span className="flex items-center gap-1 text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-1 rounded-full border border-purple-100">
                                                                            💜 Wallet: {formatMoney(displayWallet)}
                                                                        </span>
                                                                    )}
                                                                    {displayBank > 0 && (
                                                                        <span className="flex items-center gap-1 text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-1 rounded-full border border-teal-100">
                                                                            🏦 Bank: {formatMoney(displayBank)}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {/* Dual Tracking Timelines for Bank + Wallet */}
                                                                <div className="space-y-4 mt-2">
                                                                    {/* Wallet Timeline - Only if Wallet was used for this item */}
                                                                    {displayWallet > 0 && (
                                                                        <div className="flex flex-col gap-1">
                                                                            <span className="text-[9px] font-black uppercase text-purple-600 flex items-center gap-1">
                                                                                <span className="text-[10px]">💜</span> Wallet Refund Tracking
                                                                            </span>
                                                                            <div className="flex items-center gap-0 max-w-sm">
                                                                                <div className="flex items-center group">
                                                                                    <div className="flex flex-col items-center">
                                                                                        <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 flex items-center justify-center text-white ring-2 ring-emerald-100 ring-offset-1">
                                                                                            <Check size={8} strokeWidth={4} />
                                                                                        </div>
                                                                                        <span className="text-[7px] font-black uppercase text-emerald-600 mt-0.5">Initiated</span>
                                                                                    </div>
                                                                                    <div className="w-10 h-0.5 mx-1 mb-2.5 bg-emerald-500" />
                                                                                </div>
                                                                                <div className="flex items-center group">
                                                                                    <div className="flex flex-col items-center">
                                                                                        <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 flex items-center justify-center text-white ring-2 ring-emerald-100 ring-offset-1">
                                                                                            <Check size={8} strokeWidth={4} />
                                                                                        </div>
                                                                                        <span className="text-[7px] font-black uppercase text-emerald-600 mt-0.5">Processed</span>
                                                                                    </div>
                                                                                    <div className="w-10 h-0.5 mx-1 mb-2.5 bg-emerald-500" />
                                                                                </div>
                                                                                <div className="flex flex-col items-center">
                                                                                    <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 flex items-center justify-center text-white ring-2 ring-emerald-100 ring-offset-1">
                                                                                        <Check size={8} strokeWidth={4} />
                                                                                    </div>
                                                                                    <span className="text-[7px] font-black uppercase text-emerald-600 mt-0.5">Completed</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    )}

                                                                    {/* Bank Timeline - Only if Bank was used for this item (or fallback for legacy items) */}
                                                                    {(displayBank > 0 || (displayBank === 0 && displayWallet === 0)) && (
                                                                        <div className="flex flex-col gap-1">
                                                                            <span className="text-[9px] font-black uppercase text-teal-600 flex items-center gap-1">
                                                                                <span className="text-[10px]">🏦</span> Bank Refund Tracking
                                                                            </span>
                                                                            <div className="flex items-center gap-0 max-w-sm">
                                                                                <div className="flex items-center group">
                                                                                    <div className="flex flex-col items-center">
                                                                                        <div className="w-3.5 h-3.5 rounded-full bg-emerald-500 flex items-center justify-center text-white ring-2 ring-emerald-100 ring-offset-1">
                                                                                            <Check size={8} strokeWidth={4} />
                                                                                        </div>
                                                                                        <span className="text-[7px] font-black uppercase text-emerald-600 mt-0.5">Initiated</span>
                                                                                    </div>
                                                                                    <div className={`w-10 h-0.5 mx-1 mb-2.5 ${ (item.refundStatus === 'processing' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'processing' || order.refundStatus === 'completed') ? 'bg-emerald-500' : 'bg-gray-200'}`} />
                                                                                </div>
                                                                                <div className="flex items-center group">
                                                                                    <div className="flex flex-col items-center">
                                                                                        <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ring-offset-1 ${ (item.refundStatus === 'processing' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'processing' || order.refundStatus === 'completed' || order.refundGatewayStatus === 'processed') ? 'bg-emerald-500 ring-2 ring-emerald-100' : 'bg-gray-200'}`}>
                                                                                            {(item.refundStatus === 'processing' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'processing' || order.refundStatus === 'completed' || order.refundGatewayStatus === 'processed') ? <Check size={8} strokeWidth={4} /> : <div className="w-1 h-1 rounded-full bg-gray-400" />}
                                                                                        </div>
                                                                                        <span className={`text-[7px] font-black uppercase mt-0.5 whitespace-nowrap ${ (item.refundStatus === 'processing' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'processing' || order.refundStatus === 'completed' || order.refundGatewayStatus === 'processed') ? 'text-emerald-600' : 'text-gray-400'}`}>Processing</span>
                                                                                    </div>
                                                                                    <div className={`w-10 h-0.5 mx-1 mb-2.5 ${ (item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'completed' || order.refundCreditStatus === 'credited') ? 'bg-emerald-500' : 'bg-gray-200'}`} />
                                                                                </div>
                                                                                <div className="flex flex-col items-center">
                                                                                    <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-white ring-offset-1 ${ (item.refundStatus === 'completed' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'completed' || order.refundCreditStatus === 'credited') ? 'bg-emerald-500 ring-2 ring-emerald-100' : 'bg-gray-200'}`}>
                                                                                        {(item.refundStatus === 'completed' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'completed' || order.refundCreditStatus === 'credited') ? <Check size={8} strokeWidth={4} /> : <div className="w-1 h-1 rounded-full bg-gray-400" />}
                                                                                    </div>
                                                                                    <span className={`text-[7px] font-black uppercase mt-0.5 whitespace-nowrap ${ (item.refundStatus === 'completed' || item.refundStatus === 'completed' || item.refundCreditStatus === 'credited' || order.refundStatus === 'completed' || order.refundCreditStatus === 'credited') ? 'text-emerald-600' : 'text-gray-400'}`}>Completed</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {/* Total row */}
                                        <div className="px-5 py-3 bg-gray-50 flex justify-between items-center">
                                            <p className="text-xs font-black uppercase tracking-widest text-gray-500">Total Cancelled Refund</p>
                                            <p className="text-sm font-black text-gray-900">{formatMoney(totalCancelledAmount)}</p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Timeline */}
                            <div className="rounded-xl border border-gray-200 p-5">
                                <h2 className="mb-5 text-lg font-bold text-gray-900">Refund Status Timeline</h2>
                                <div className="space-y-4">
                                    {isSplit ? (
                                        <div className="grid gap-8 sm:grid-cols-2">
                                            {/* Wallet Track */}
                                            <div className="space-y-4">
                                                <div className="flex items-center gap-2 pb-2 border-b border-purple-100">
                                                    <span className="text-[10px] font-black uppercase tracking-widest text-purple-600">💜 Wallet Refund Status</span>
                                                </div>
                                                {timeline.filter(s => s.key === 'initiated' || s.key === 'wallet').map((step, idx, arr) => (
                                                    <div key={step.key} className="flex gap-3">
                                                        <div className="flex flex-col items-center">
                                                            <div className={`h-4 w-4 rounded-full flex items-center justify-center ${
                                                                step.done ? 'bg-emerald-500' : 'bg-slate-200'
                                                            }`}>
                                                                {step.done && <Check size={10} className="text-white" />}
                                                            </div>
                                                            {idx < arr.length - 1 && (
                                                                <div className={`h-full w-0.5 ${step.done ? 'bg-emerald-200' : 'bg-slate-200'}`} />
                                                            )}
                                                        </div>
                                                        <div className={idx < arr.length - 1 ? "pb-4" : ""}>
                                                            <p className={`text-xs font-black uppercase tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                                            <p className="text-[10px] font-bold text-slate-500 mt-0.5">{step.date}</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>

                                            {/* Bank Track */}
                                            <div className="space-y-4">
                                                <div className="flex items-center gap-2 pb-2 border-b border-teal-100">
                                                    <span className="text-[10px] font-black uppercase tracking-widest text-teal-600">🏦 Bank Transfer Status</span>
                                                </div>
                                                {timeline.filter(s => s.key === 'initiated' || s.key === 'processing' || s.key === 'gateway' || s.key === 'credited').map((step, idx, arr) => (
                                                    <div key={step.key} className="flex gap-3">
                                                        <div className="flex flex-col items-center">
                                                            <div className={`h-4 w-4 rounded-full flex items-center justify-center ${
                                                                step.done ? 'bg-emerald-500' : 'bg-slate-200'
                                                            }`}>
                                                                {step.done && <Check size={10} className="text-white" />}
                                                            </div>
                                                            {idx < arr.length - 1 && (
                                                                <div className={`h-full w-0.5 ${step.done ? 'bg-emerald-200' : 'bg-slate-200'}`} />
                                                            )}
                                                        </div>
                                                        <div className={idx < arr.length - 1 ? "pb-4" : ""}>
                                                            <p className={`text-xs font-black uppercase tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                                            <p className="text-[10px] font-bold text-slate-500 mt-0.5">{step.date}</p>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-6">
                                            {timeline.map((step, idx, arr) => (
                                                <div key={step.key} className="flex gap-4">
                                                    <div className="flex flex-col items-center">
                                                        <div className={`h-6 w-6 rounded-full flex items-center justify-center border-4 ${
                                                            step.done ? 'bg-emerald-500 border-emerald-100' : 'bg-white border-slate-100'
                                                        }`}>
                                                            {step.done ? (
                                                                <Check size={12} className="text-white" />
                                                            ) : (
                                                                <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                                            )}
                                                        </div>
                                                        {idx < arr.length - 1 && (
                                                            <div className={`h-12 w-0.5 ${step.done ? 'bg-emerald-500' : 'bg-slate-100'}`} />
                                                        )}
                                                    </div>
                                                    <div className={idx < arr.length - 1 ? "pb-2" : ""}>
                                                        <p className={`text-sm font-black uppercase tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>
                                                            {step.label}
                                                        </p>
                                                        <p className="text-xs font-bold text-slate-500 mt-1">{step.date}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                </div>
                            </div>
                        </div>

                        {/* Footer Actions */}
                        <div className="grid gap-3 border-t border-gray-200 bg-gray-50 px-6 py-5 sm:grid-cols-2">
                            <Link
                                href="/ordered-products"
                                className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition-colors"
                            >
                                Back to Orders
                            </Link>
                            <Link
                                href={`/support?topic=refund&orderId=${encodeURIComponent(orderId)}`}
                                className="inline-flex items-center justify-center gap-2 rounded-lg border border-teal-700 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50 transition-colors"
                            >
                                <Headset className="h-4 w-4" />
                                Contact Support
                            </Link>
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}
