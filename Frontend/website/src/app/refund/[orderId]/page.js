'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { 
    ArrowLeft, 
    Banknote, 
    CalendarDays, 
    CircleCheckBig, 
    CircleDotDashed, 
    Clock3, 
    CreditCard, 
    Headset, 
    Loader2, 
    ReceiptText, 
    AlertCircle, 
    CheckCircle2,
    ShieldCheck,
    Info,
    Building2,
    Smartphone,
    Search
} from 'lucide-react';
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

function getRefundStatusInfo(status, gatewayStatus, creditStatus, order) {
    const normalized = String(status || 'pending').toLowerCase();
    const normalizedGateway = String(gatewayStatus || '').toLowerCase();
    const normalizedCredit = String(creditStatus || 'none').toLowerCase();

    const walletAmount = Number(order?.walletAmount || 0);
    const razorpayAmount = Number(order?.razorpayAmount || 0);
    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const isWalletOnly = walletAmount > 0 && razorpayAmount === 0;
    const isSplit = walletAmount > 0 && razorpayAmount > 0;

    if (normalized === 'failed') {
        return {
            title: 'Refund Failed',
            message: 'Unfortunately, your refund could not be processed. No amount was credited. Please contact support.',
            icon: AlertCircle,
            color: '#e11d48',
            bgColor: '#fff1f2',
            borderColor: '#fecdd3',
            statusLabel: 'Refund Failed',
            showSupport: true,
        };
    }

    // ── Wallet-only order credited ──
    if (isWalletOnly && walletDone) {
        return {
            title: 'Wallet Refund Successful',
            message: `₹${walletAmount.toFixed(2)} has been credited back to your Kure Medi wallet.`,
            icon: CheckCircle2,
            color: '#059669',
            bgColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            statusLabel: 'Wallet Credited',
        };
    }

    if (normalizedCredit === 'credited' || normalized === 'completed') {
        return {
            title: 'Refund Successful',
            message: isSplit 
                ? `Wallet portion (${formatMoney(walletAmount)}) credited instantly. UPI portion (${formatMoney(razorpayAmount)}) refunded to bank.`
                : 'Your refund has been successfully credited to your bank account.',
            icon: CheckCircle2,
            color: '#059669',
            bgColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            statusLabel: 'Credited',
        };
    }

    if (normalizedGateway === 'processed' || normalizedCredit === 'pending_credit') {
        return {
            title: 'Refund Processed',
            message: 'The payment gateway has confirmed your refund. Waiting for the bank to credit it.',
            icon: CircleDotDashed,
            color: '#2563eb',
            bgColor: '#eff6ff',
            borderColor: '#bfdbfe',
            statusLabel: 'Processed',
        };
    }

    if (isSplit && walletDone && normalized === "processing") {
        return {
            title: 'Partial Refund Successful',
            message: 'Wallet portion credited successfully! The remaining amount will reach your bank within 5-7 working days.',
            icon: CheckCircle2,
            color: '#059669',
            bgColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            statusLabel: 'Wallet Refunded',
        };
    }

    if (normalized === 'processing') {
        return {
            title: isWalletOnly ? 'Wallet Refund In Progress' : 'Refund Processing',
            message: isWalletOnly 
                ? 'Your refund is being credited to your Kure Medi wallet. This usually completes instantly.'
                : 'Your refund is being processed and will be credited to your bank account within 5-7 working days.',
            icon: Clock3,
            color: '#2563eb',
            bgColor: '#eff6ff',
            borderColor: '#bfdbfe',
            statusLabel: 'Processing',
        };
    }

    return {
        title: 'Refund Initiated',
        message: 'Your refund has been initiated and is being processed. It usually takes 5-7 working days to reach your account.',
        icon: Clock3,
        color: '#d97706',
        bgColor: '#fffbeb',
        borderColor: '#fde68a',
        statusLabel: 'Refund Initiated',
    };
}

export default function RefundPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const orderId = String(params?.orderId || '').trim();
    const lineItemId = String(searchParams?.get('lineItem') || '').trim();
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
            try {
                const data = await api.getOrderTracking(orderId);
                if (data?.order && !cancelled) {
                    setOrder(data.order);
                } else {
                    throw new Error('Refund details not found.');
                }
            } catch (err) {
                if (!cancelled) setError(err.message || 'Error loading details.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadOrder();
        return () => { cancelled = true; };
    }, [orderId]);

    const selectedItem = useMemo(() => {
        if (!order) return null;
        const list = flattenOrderedProducts([order]);
        if (lineItemId) return list.find((item) => String(item.id) === lineItemId) || list[0];
        return list[0] || null;
    }, [lineItemId, order]);

    const refundStatus = String(selectedItem?.refundStatus || order?.refundStatus || 'pending').toLowerCase();
    const refundGatewayStatus = String(selectedItem?.refundGatewayStatus || order?.refundGatewayStatus || '').toLowerCase();
    const refundCreditStatus = String(selectedItem?.refundCreditStatus || order?.refundCreditStatus || 'none').toLowerCase();
    const statusInfo = getRefundStatusInfo(refundStatus, refundGatewayStatus, refundCreditStatus, order);
    
    const walletAmount = Number(order?.walletAmount || 0);
    const razorpayAmount = Number(order?.razorpayAmount || 0);
    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const isWalletOnly = walletAmount > 0 && razorpayAmount === 0;
    const isSplit = walletAmount > 0 && razorpayAmount > 0;

    const refundAmountTotal = isSplit 
        ? walletAmount + razorpayAmount 
        : (Number(selectedItem?.refundAmount || order?.refundAmount || 0) || (Number(order?.payableAmount || 0) - Number(order?.refundDeduction || 0)));

    const refundMethod = isWalletOnly 
        ? "Kure Medi Wallet" 
        : isSplit ? "Wallet + UPI (Split)" : "UPI (Bank Account)";
    
    const expectedCredit = isWalletOnly ? 'Instant (Wallet)' : isSplit ? 'Wallet: Instant | UPI: 5-7 days' : 'Within 5-7 working days';
    const processedOn = selectedItem?.refundCreditedAt || order?.refundCreditedAt || selectedItem?.refundGatewayUpdatedAt || order?.refundGatewayUpdatedAt || selectedItem?.refundTime || order?.refundTime || null;
    const refundInitiatedOn = selectedItem?.refundRequestedAt || order?.refundRequestedAt || order?.updatedAt || order?.createdAt || null;

    const refundId = selectedItem?.refundId || order?.refundId || `rfnd_${String(orderId).slice(-12)}`;
    const paymentId = order?.razorpayPaymentId || `pay_${String(orderId).slice(-12)}`;
    const rrn = order?.bankRRN || order?.razorpayRRN || "-";

    const timelineSteps = useMemo(() => {
        const steps = [
            {
                key: 'initiated',
                label: 'Refund Initiated',
                date: formatIndianDateTime(refundInitiatedOn),
                done: true,
            },
            {
                key: 'wallet',
                label: 'Wallet Credited',
                date: walletDone ? (order?.refundCreditedAt ? formatIndianDateTime(order.refundCreditedAt) : 'Done') : 'Pending',
                done: walletDone || (isSplit && ['processing', 'completed'].includes(refundStatus)),
                hidden: !walletAmount,
            },
            {
                key: 'processing',
                label: isSplit ? 'Gateway Processing (UPI)' : 'Gateway Processing',
                date: '3-5 working days',
                done: ['processing', 'completed'].includes(refundStatus) || refundGatewayStatus === 'processed',
                hidden: !razorpayAmount,
            },
            {
                key: 'credited',
                label: 'Amount Credited to Bank',
                date: refundCreditStatus === 'credited' ? formatIndianDateTime(order?.refundCreditedAt) : 'Within 7 days',
                done: refundCreditStatus === 'credited',
                hidden: !razorpayAmount,
            }
        ];
        return steps.filter(s => !s.hidden);
    }, [refundStatus, refundCreditStatus, refundGatewayStatus, walletDone, razorpayAmount, walletAmount, order, refundInitiatedOn]);

    if (loading) return (
        <div className="flex min-h-screen items-center justify-center bg-white">
            <div className="text-center">
                <Loader2 className="mx-auto h-10 w-10 animate-spin text-teal-600" />
                <p className="mt-4 text-slate-500 font-medium">Loading refund details...</p>
            </div>
        </div>
    );

    if (error) return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
            <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-10 text-center shadow-xl">
                <AlertCircle className="mx-auto h-16 w-16 text-rose-500" />
                <h2 className="mt-6 text-2xl font-black text-slate-900">Refund not found</h2>
                <p className="mt-2 text-slate-600">{error}</p>
                <Link href="/ordered-products" className="mt-8 inline-block rounded-2xl bg-slate-900 px-10 py-4 text-sm font-bold text-white shadow-lg">Go Back</Link>
            </div>
        </div>
    );

    return (
        <main className="min-h-screen bg-slate-50 pb-16">
            {/* Header Bar */}
            <div className="sticky top-0 z-10 border-b border-slate-100 bg-white/80 px-4 py-4 backdrop-blur-md">
                <div className="mx-auto flex max-w-4xl items-center justify-between">
                    <button onClick={() => window.history.back()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-white transition-all">
                        <ArrowLeft size={18} /> Back
                    </button>
                    <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest">{refundId}</span>
                </div>
            </div>

            <div className="mx-auto mt-6 max-w-4xl px-4">
                {/* Cancellation Banner */}
                {justCancelled && (
                    <div className="mb-6 flex items-center gap-4 rounded-[28px] border border-emerald-100 bg-emerald-50/50 p-6 backdrop-blur-sm shadow-sm">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                            <CircleCheckBig size={28} />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-emerald-900">Order Cancelled Successfully</h2>
                            <p className="text-sm text-emerald-700 font-medium">Refund initiated. Check timeline below for details.</p>
                        </div>
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="lg:col-span-2 space-y-6">
                        {/* Status Header Card */}
                        <div className="overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-sm transition-all hover:shadow-md">
                            <div className="p-8" style={{ backgroundColor: statusInfo.bgColor }}>
                                <div className="flex flex-col sm:flex-row items-start gap-6">
                                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
                                        <statusInfo.icon size={28} color={statusInfo.color} />
                                    </div>
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-2">
                                            <span className="h-2 w-2 rounded-full animate-pulse" style={{ backgroundColor: statusInfo.color }} />
                                            <span className="text-[10px] font-black uppercase tracking-[2px] text-slate-400">{statusInfo.statusLabel}</span>
                                        </div>
                                        <h1 className="text-4xl font-black text-slate-900 leading-[1.1] tracking-tight">{statusInfo.title}</h1>
                                        <p className="mt-3 text-slate-600 font-medium leading-relaxed">{statusInfo.message}</p>
                                        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                                            <div className="flex items-center gap-1.5 rounded-full bg-white/60 px-3 py-1 ring-1 ring-slate-200">
                                                <Search size={10} className="text-slate-400" />
                                                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">#{formatOrderNumber(order?._id)}</span>
                                            </div>
                                            <span className="text-[10px] font-bold text-slate-400 truncate max-w-[200px]">{selectedItem?.productName}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Destination Card (New Section from Mobile) */}
                            {razorpayAmount > 0 && (
                                <div className="border-t border-slate-100 bg-white p-8">
                                    <h3 className="text-sm font-black text-slate-900 mb-6 uppercase tracking-widest">Refund Destination</h3>
                                    <div className="grid gap-6 sm:grid-cols-2">
                                        <div className="flex items-center justify-between rounded-2xl border border-slate-50 bg-slate-50/30 p-4">
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Method</p>
                                                <p className="text-sm font-black text-slate-800">{refundMethod}</p>
                                            </div>
                                            <CreditCard size={20} className="text-slate-300" />
                                        </div>
                                        {order?.razorpayBank && (
                                            <div className="flex items-center justify-between rounded-2xl border border-slate-50 bg-slate-50/30 p-4">
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Bank Name</p>
                                                    <p className="text-sm font-black text-slate-800">{order.razorpayBank}</p>
                                                </div>
                                                <Building2 size={20} className="text-slate-300" />
                                            </div>
                                        )}
                                        {order?.razorpayVpa && (
                                            <div className="flex items-center justify-between rounded-2xl border border-slate-50 bg-slate-50/30 p-4 sm:col-span-2">
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">UPI ID / VPA</p>
                                                    <p className="text-sm font-black text-slate-800 font-mono tracking-tight">{order.razorpayVpa}</p>
                                                </div>
                                                <Smartphone size={20} className="text-slate-300" />
                                            </div>
                                        )}
                                    </div>
                                    {isSplit && (
                                        <div className="mt-6 flex items-center gap-2 rounded-xl bg-blue-50/50 p-3 ring-1 ring-blue-100">
                                            <Info size={14} className="text-blue-500 shrink-0" />
                                            <p className="text-[10px] font-bold text-blue-600 leading-tight">Refund will be split between your Wallet and original Payment Source.</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Summary Grid */}
                            <div className="border-t border-slate-100 bg-white p-8">
                                <div className="grid gap-8 sm:grid-cols-2">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <div className="h-5 w-5 rounded-md bg-teal-50 flex items-center justify-center">
                                                <Banknote size={12} className="text-teal-600" />
                                            </div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Refund Amount</p>
                                        </div>
                                        <p className="text-3xl font-black text-slate-900 tracking-tight">{formatMoney(refundAmountTotal)}</p>
                                        {isSplit && (
                                            <p className="mt-1 text-[10px] font-bold text-slate-400 tracking-tighter uppercase">
                                                {formatMoney(walletAmount)} Wallet + {formatMoney(razorpayAmount)} Bank
                                            </p>
                                        )}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <div className="h-5 w-5 rounded-md bg-amber-50 flex items-center justify-center">
                                                <Clock3 size={12} className="text-amber-600" />
                                            </div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Expected By</p>
                                        </div>
                                        <p className="text-base font-black text-slate-800">{expectedCredit}</p>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Processed: {formatIndianDate(processedOn)}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Timeline Card */}
                        <div className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
                            <h3 className="text-xl font-black text-slate-900 mb-8 flex items-center gap-3">
                                <Clock3 className="text-teal-600" size={24} /> Refund Status Timeline
                            </h3>
                            <div className="space-y-0">
                                {isSplit ? (
                                    <>
                                        {/* Wallet Section */}
                                        <div className="flex items-center gap-3 mb-6">
                                            <span className="text-[10px] font-black text-purple-600 uppercase tracking-[2px]">💜 Wallet Refund</span>
                                            <div className="flex-1 h-[1px] bg-purple-100/50" />
                                        </div>
                                        {timelineSteps.filter(s => s.key === 'initiated' || s.key === 'wallet').map((step, idx, arr) => (
                                            <div key={step.key} className="flex gap-6 group">
                                                <div className="flex flex-col items-center">
                                                    <div className={`flex h-10 w-10 items-center justify-center rounded-full border-4 transition-all ${
                                                        step.done ? 'border-emerald-100 bg-emerald-500 text-white shadow-lg shadow-emerald-200' : 'border-slate-50 bg-slate-100 text-slate-300'
                                                    }`}>
                                                        {step.done ? <CheckCircle2 size={20} /> : <div className="h-2.5 w-2.5 rounded-full bg-current" />}
                                                    </div>
                                                    {idx < arr.length - 1 && (
                                                        <div className={`h-12 w-[3px] rounded-full ${step.done ? 'bg-emerald-500/20' : 'bg-slate-100'}`} />
                                                    )}
                                                </div>
                                                <div className="pt-1.5 pb-8">
                                                    <p className={`text-base font-black tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                                    <p className="mt-1 text-[10px] font-bold text-slate-500 uppercase tracking-widest">{step.date}</p>
                                                </div>
                                            </div>
                                        ))}

                                        {/* Bank Section */}
                                        <div className="flex items-center gap-3 mt-4 mb-6">
                                            <span className="text-[10px] font-black text-teal-600 uppercase tracking-[2px]">🏦 Bank Transfer</span>
                                            <div className="flex-1 h-[1px] bg-teal-100/50" />
                                        </div>
                                        {timelineSteps.filter(s => s.key === 'processing' || s.key === 'credited').map((step, idx, arr) => (
                                            <div key={step.key} className="flex gap-6 group">
                                                <div className="flex flex-col items-center">
                                                    <div className={`flex h-10 w-10 items-center justify-center rounded-full border-4 transition-all ${
                                                        step.done ? 'border-emerald-100 bg-emerald-500 text-white shadow-lg shadow-emerald-200' : 'border-slate-50 bg-slate-100 text-slate-300'
                                                    }`}>
                                                        {step.done ? <CheckCircle2 size={20} /> : <div className="h-2.5 w-2.5 rounded-full bg-current" />}
                                                    </div>
                                                    {idx < arr.length - 1 && (
                                                        <div className={`h-12 w-[3px] rounded-full ${step.done ? 'bg-emerald-500/20' : 'bg-slate-100'}`} />
                                                    )}
                                                </div>
                                                <div className="pt-1.5 pb-8">
                                                    <p className={`text-base font-black tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                                    <p className="mt-1 text-[10px] font-bold text-slate-500 uppercase tracking-widest">{step.date}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </>
                                ) : (
                                    /* Non-split standard rendering */
                                    timelineSteps.map((step, idx) => (
                                        <div key={step.key} className="flex gap-6 group">
                                            <div className="flex flex-col items-center">
                                                <div className={`flex h-10 w-10 items-center justify-center rounded-full border-4 transition-all ${
                                                    step.done ? 'border-emerald-100 bg-emerald-500 text-white shadow-lg shadow-emerald-200' : 'border-slate-50 bg-slate-100 text-slate-300'
                                                }`}>
                                                    {step.done ? <CheckCircle2 size={20} /> : <div className="h-2.5 w-2.5 rounded-full bg-current" />}
                                                </div>
                                                {idx < timelineSteps.length - 1 && (
                                                    <div className={`h-12 w-[3px] rounded-full ${step.done ? 'bg-emerald-500/20' : 'bg-slate-100'}`} />
                                                )}
                                            </div>
                                            <div className="pt-1.5 pb-8">
                                                <p className={`text-base font-black tracking-tight ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                                <p className="mt-1 text-[10px] font-bold text-slate-500 uppercase tracking-widest">{step.date}</p>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Sidebar Details */}
                    <div className="space-y-6">
                        {/* Transaction Details (Grid Style from Mobile) */}
                        <div className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
                            <h4 className="text-[10px] font-black uppercase tracking-[3px] text-slate-400 mb-8">System Identifiers</h4>
                            <div className="grid gap-6">
                                <div>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Payment ID</p>
                                    <p className="text-xs font-black text-slate-900 break-all font-mono leading-tight">{isWalletOnly ? "N/A" : paymentId}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Refund ID</p>
                                    <p className="text-xs font-black text-slate-900 break-all font-mono leading-tight">{refundId}</p>
                                </div>
                                {razorpayAmount > 0 && (
                                    <div>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Bank RRN</p>
                                        <p className="text-xs font-black text-emerald-600 font-mono leading-tight">{rrn}</p>
                                    </div>
                                )}
                                <div className="pt-4 mt-2 border-t border-slate-50">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Order Object ID</p>
                                    <p className="text-xs font-black text-slate-400 font-mono leading-tight">{orderId}</p>
                                </div>
                            </div>
                        </div>

                        {/* Reference ID Highlight Box */}
                        <div className={`rounded-3xl border p-6 flex items-start gap-4 shadow-sm transition-transform hover:scale-[1.02] ${isWalletOnly ? 'bg-purple-50/50 border-purple-100' : 'bg-emerald-50/50 border-emerald-100'}`}>
                            <div className={`h-10 w-10 rounded-2xl items-center justify-center flex ${isWalletOnly ? 'bg-purple-100 text-purple-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                <ReceiptText size={20} />
                            </div>
                            <div>
                                <p className={`text-[10px] font-black uppercase tracking-widest ${isWalletOnly ? 'text-purple-900' : 'text-emerald-900'}`}>{isWalletOnly ? 'Wallet Refund ID' : 'Reference ID'}</p>
                                <p className={`text-xs font-black mt-1 font-mono break-all ${isWalletOnly ? 'text-purple-700' : 'text-emerald-700'}`}>{refundId}</p>
                            </div>
                        </div>

                        {/* Security & Support */}
                        <div className="rounded-[32px] border border-slate-900 bg-slate-900 p-8 text-white shadow-xl shadow-slate-200">
                            <ShieldCheck className="text-teal-400 mb-6" size={40} strokeWidth={2.5} />
                            <h4 className="text-lg font-black tracking-tight">Enterprise Security</h4>
                            <p className="mt-2 text-[10px] font-bold text-slate-500 leading-relaxed uppercase tracking-widest">
                                Protected by 256-bit SSL encryption. Processed via Razorpay secure gateway.
                            </p>
                        </div>

                        <div className="rounded-[32px] border border-slate-200 bg-white p-6 shadow-sm text-center">
                            <p className="text-[10px] font-bold text-slate-500 uppercase mb-4 tracking-widest">Need help?</p>
                            <Link href="/support" className="flex w-full items-center justify-center gap-2 rounded-2xl bg-teal-800 py-4 text-xs font-black text-white shadow-lg shadow-teal-900/10 transition-all hover:bg-teal-900 hover:-translate-y-0.5">
                                <Headset size={16} /> Contact Support
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Main Action Buttons */}
                <div className="mt-10 flex flex-wrap gap-4 justify-center">
                    <Link href="/ordered-products" className="min-w-[200px] flex items-center justify-center rounded-2xl bg-slate-900 py-4 px-8 text-xs font-black text-white shadow-xl transition-all hover:bg-slate-800 hover:scale-105 active:scale-95">
                        Back to Orders
                    </Link>
                </div>
            </div>
        </main>
    );
}
