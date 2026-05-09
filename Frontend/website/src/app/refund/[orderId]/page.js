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
    Info
} from 'lucide-react';
import * as api from '@/api';
import { flattenOrderedProducts, formatOrderNumber } from '@/utils/orders';

const formatMoney = (value) =>
    `₹${Number(value || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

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

function getRefundStatusInfo(status, gatewayStatus, creditStatus, creditedAt, order) {
    const normalized = String(status || 'pending').toLowerCase();
    const normalizedGateway = String(gatewayStatus || '').toLowerCase();
    const normalizedCredit = String(creditStatus || 'none').toLowerCase();

    if (normalized === 'failed') {
        return {
            title: 'Refund Unsuccessful',
            message: 'Your refund could not be processed automatically. Our team is looking into it.',
            icon: AlertCircle,
            color: 'red',
            statusLabel: 'Failed',
            showSupport: true,
        };
    }

    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const walletAmt = Number(order?.walletAmount || 0);
    const bankAmt = Number(order?.razorpayAmount || 0);
    const isWalletOnly = walletAmt > 0 && bankAmt === 0;
    const isSplit = walletAmt > 0 && bankAmt > 0;

    // ── Wallet-only credited ──
    if (isWalletOnly && walletDone) {
        return {
            title: 'Refund Completed',
            message: `₹${walletAmt.toFixed(2)} has been credited to your Kure Medi wallet.`,
            icon: CheckCircle2,
            color: 'emerald',
            statusLabel: 'Completed',
        };
    }

    // ── Bank portion actually credited ──
    if (normalizedCredit === 'credited') {
        return {
            title: 'Refund Successful',
            message: isSplit 
                ? 'Both your Wallet and Bank portions have been successfully refunded.'
                : 'The amount has been successfully credited to your bank account.',
            icon: CheckCircle2,
            color: 'emerald',
            statusLabel: 'Credited to Bank',
        };
    }

    // ── Bank portion processed by gateway ──
    if (normalizedGateway === 'processed' || normalizedCredit === 'pending_credit') {
        return {
            title: 'Refund Processed',
            message: 'Gateway has confirmed the refund. It may take 2-4 days to reflect in your bank statement.',
            icon: CircleDotDashed,
            color: 'blue',
            statusLabel: 'Processed',
        };
    }

    if (normalized === 'processing') {
        return {
            title: 'Refund Processing',
            message: 'We are processing your refund request. This usually takes 5-7 working days for bank transfers.',
            icon: Clock3,
            color: 'blue',
            statusLabel: 'Processing',
        };
    }

    return {
        title: 'Refund Initiated',
        message: 'Your refund request has been received and is currently under review.',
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
    const justCancelled = searchParams?.get('justCancelled') === '1';

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        const loadOrder = async () => {
            if (!orderId) {
                setError('Order ID missing.');
                setLoading(false);
                return;
            }
            try {
                const data = await api.getOrderTracking(orderId);
                if (data?.order && !cancelled) {
                    setOrder(data.order);
                } else {
                    throw new Error('Order details not found.');
                }
            } catch (err) {
                if (!cancelled) setError(err.message || 'Error loading refund.');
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
    const statusInfo = getRefundStatusInfo(refundStatus, refundGatewayStatus, refundCreditStatus, selectedItem?.refundCreditedAt || order?.refundCreditedAt, order);
    
    const walletAmount = Number(order?.walletAmount || 0);
    const bankAmount = Number(order?.razorpayAmount || 0);
    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const isWalletOnly = walletAmount > 0 && bankAmount === 0;
    const isSplit = walletAmount > 0 && bankAmount > 0;

    const totalRefundAmount = Number(selectedItem?.refundAmount || order?.refundAmount || 0) || 
                             (Number(order?.payableAmount || 0) - Number(order?.refundDeduction || 0));

    const timeline = [
        {
            key: 'initiated',
            label: 'Refund Initiated',
            date: formatIndianDateTime(order?.refundRequestedAt || order?.updatedAt),
            done: true,
        },
        {
            key: 'wallet',
            label: 'Wallet Credited',
            date: walletDone ? (order?.refundCreditedAt ? formatIndianDateTime(order.refundCreditedAt) : 'Done') : 'Pending',
            done: walletDone,
            hidden: !walletAmount,
        },
        {
            key: 'processing',
            label: 'Gateway Processing',
            date: '3-5 working days',
            done: ['processing', 'completed'].includes(refundStatus) || refundGatewayStatus === 'processed',
            hidden: !bankAmount,
        },
        {
            key: 'credited',
            label: 'Credited to Bank',
            date: refundCreditStatus === 'credited' ? formatIndianDateTime(order?.refundCreditedAt) : 'Within 7 days',
            done: refundCreditStatus === 'credited',
            hidden: !bankAmount,
        }
    ].filter(s => !s.hidden);

    if (loading) return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
            <div className="text-center">
                <Loader2 className="mx-auto h-10 w-10 animate-spin text-teal-600" />
                <p className="mt-4 text-slate-500 font-medium">Fetching secure refund details...</p>
            </div>
        </div>
    );

    if (error) return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
            <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-lg">
                <AlertCircle className="mx-auto h-12 w-12 text-rose-500" />
                <h2 className="mt-4 text-xl font-bold text-slate-900">Unable to load details</h2>
                <p className="mt-2 text-slate-600">{error}</p>
                <Link href="/ordered-products" className="mt-6 inline-block rounded-xl bg-slate-900 px-6 py-2.5 text-sm font-bold text-white">Back to Orders</Link>
            </div>
        </div>
    );

    return (
        <main className="min-h-screen bg-slate-50 pb-12">
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur-md">
                <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
                    <button onClick={() => window.history.back()} className="flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-teal-600">
                        <ArrowLeft size={18} /> Back
                    </button>
                    <span className="text-xs font-black uppercase tracking-widest text-slate-400">Secure Refund Portal</span>
                    <div className="w-10" />
                </div>
            </header>

            <div className="mx-auto mt-6 max-w-4xl px-4">
                {justCancelled && (
                    <div className="mb-6 flex items-center gap-4 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-6 backdrop-blur-sm">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                            <CircleCheckBig size={28} />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-emerald-900">Order Cancelled Successfully</h2>
                            <p className="text-sm text-emerald-700">We've initiated your refund. It will reflect in your account as per the timeline below.</p>
                        </div>
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="lg:col-span-2 space-y-6">
                        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
                            <div className="p-8">
                                <div className="flex items-center gap-2 mb-6">
                                    <span className={`h-2.5 w-2.5 rounded-full animate-pulse ${statusInfo.color === 'emerald' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                    <span className="text-xs font-black uppercase tracking-widest text-slate-400">{statusInfo.statusLabel}</span>
                                </div>
                                <h1 className="text-4xl font-black text-slate-900 leading-tight">{statusInfo.title}</h1>
                                <p className="mt-4 text-slate-600 leading-relaxed font-medium">{statusInfo.message}</p>
                                
                                {statusInfo.showSupport && (
                                    <Link href="/support" className="mt-8 flex items-center justify-center gap-2 rounded-2xl bg-rose-50 py-4 text-sm font-black text-rose-600 transition-all hover:bg-rose-100">
                                        <Headset size={18} /> Contact Support
                                    </Link>
                                )}
                            </div>

                            <div className="border-t border-slate-100 bg-slate-50/50 p-8">
                                <div className="flex flex-wrap items-end justify-between gap-4">
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-1">Total Refundable Amount</p>
                                        <div className="flex items-baseline gap-2">
                                            <span className="text-3xl font-black text-slate-900">{formatMoney(totalRefundAmount)}</span>
                                            {Number(order?.refundDeduction || 0) > 0 && (
                                                <span className="text-xs font-bold text-rose-500 line-through decoration-2 opacity-60">{formatMoney(order?.payableAmount)}</span>
                                            )}
                                        </div>
                                        {Number(order?.refundDeduction || 0) > 0 && (
                                            <p className="mt-1 text-[10px] font-bold text-rose-600 flex items-center gap-1 uppercase tracking-tighter">
                                                <Info size={10} /> {order?.refundDeductionReason || 'Logistics Deduction'} applied
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs font-black uppercase tracking-widest text-slate-400 mb-1">Refund Method</p>
                                        <p className="text-sm font-bold text-slate-900">{isWalletOnly ? 'Kure Medi Wallet' : isSplit ? 'Split: Wallet + Bank' : 'Original Bank Source'}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xs">
                            <h3 className="text-lg font-black text-slate-900 mb-8 flex items-center gap-2">
                                <Clock3 className="text-teal-600" size={20} /> Progress Timeline
                            </h3>
                            <div className="space-y-8">
                                {timeline.map((step, idx) => (
                                    <div key={step.key} className="flex gap-6">
                                        <div className="flex flex-col items-center">
                                            <div className={`flex h-8 w-8 items-center justify-center rounded-full border-4 ${
                                                step.done ? 'border-emerald-100 bg-emerald-500 text-white' : 'border-slate-50 bg-slate-100 text-slate-400'
                                            }`}>
                                                {step.done ? <CheckCircle2 size={16} /> : <div className="h-2 w-2 rounded-full bg-current" />}
                                            </div>
                                            {idx < timeline.length - 1 && (
                                                <div className={`h-12 w-0.5 ${step.done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                                            )}
                                        </div>
                                        <div className="pt-0.5">
                                            <p className={`text-sm font-black ${step.done ? 'text-slate-900' : 'text-slate-400'}`}>{step.label}</p>
                                            <p className="mt-1 text-xs font-bold text-slate-500 uppercase tracking-wider">{step.date}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-4">Transaction Details</h4>
                            <div className="space-y-4">
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase">Order Number</p>
                                    <p className="text-xs font-black text-slate-900 mt-0.5">#{order?.orderId || formatOrderNumber(order?._id)}</p>
                                </div>
                                {bankAmount > 0 && (
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase">Gateway Payment ID</p>
                                        <p className="text-xs font-black text-slate-900 mt-0.5 break-all">{order?.razorpayPaymentId || '-'}</p>
                                    </div>
                                )}
                                <div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase">{bankAmount > 0 ? 'Refund Reference' : 'Wallet Transaction ID'}</p>
                                    <p className="text-xs font-black text-slate-900 mt-0.5 break-all">{order?.refundId || '-'}</p>
                                </div>
                                {bankAmount > 0 && refundCreditStatus === 'credited' && (
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase">Bank RRN</p>
                                        <p className="text-xs font-black text-emerald-600 mt-0.5 font-mono">{order?.bankRRN || '-'}</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="rounded-3xl border border-slate-200 bg-linear-to-br from-slate-900 to-slate-800 p-6 text-white shadow-xl">
                            <ShieldCheck className="text-teal-400 mb-4" size={32} />
                            <h4 className="text-sm font-black">Secure Verification</h4>
                            <p className="mt-2 text-[10px] font-bold text-slate-400 leading-relaxed uppercase tracking-wider">
                                This refund is protected by bank-grade SSL encryption and processed via Razorpay secure gateway.
                            </p>
                        </div>

                        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                            <p className="text-xs font-bold text-slate-600 text-center mb-4">Need help with this refund?</p>
                            <Link href="/support" className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 py-3 text-xs font-black text-slate-900 transition-all hover:bg-slate-900 hover:text-white">
                                Raise a Support Ticket
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
