'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { 
    ArrowLeft, 
    Banknote, 
    CalendarDays, 
    CircleCheckBig, 
    Clock3, 
    CreditCard, 
    Headset, 
    Loader2, 
    ReceiptText, 
    AlertCircle, 
    CheckCircle2, 
    Check,
    Wallet,
    ShoppingBag,
    ShieldCheck,
    Info,
    ChevronRight,
    HelpCircle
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

function getRefundStatusInfo(status, gatewayStatus, creditStatus, creditedAt, order, refundAmount) {
    const normalized = String(status || 'pending').toLowerCase();
    const normalizedGateway = String(gatewayStatus || '').toLowerCase();
    const normalizedCredit = String(creditStatus || 'none').toLowerCase();

    if (normalized === 'failed') {
        return {
            title: 'Refund Unsuccessful',
            message: 'Your refund could not be processed automatically. Our support team is investigating the issue.',
            icon: AlertCircle,
            theme: 'rose',
            statusLabel: 'Failed',
            showSupport: true,
        };
    }

    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const walletAmt = Number(order?.walletAmount || 0);
    const bankAmt = Number(order?.razorpayAmount || 0);
    const isWalletOnly = walletAmt > 0 && bankAmt === 0;

    if (isWalletOnly && walletDone) {
        return {
            title: 'Wallet Refund Successful',
            message: `₹${Number(refundAmount || 0).toFixed(2)} has been credited back to your Kure Medi wallet.`,
            icon: CheckCircle2,
            theme: 'emerald',
            statusLabel: 'Wallet Credited',
        };
    }

    if (walletDone || normalizedCredit === 'credited' || normalizedGateway === 'processed') {
        return {
            title: 'Refund Successful',
            message: `₹${Number(refundAmount || 0).toFixed(2)} has been processed successfully.`,
            icon: CheckCircle2,
            theme: 'emerald',
            statusLabel: 'Completed',
        };
    }

    if (normalized === 'processing' || normalized === 'pending') {
        return {
            title: isWalletOnly ? 'Wallet Refund In Progress' : 'Refund Processing',
            message: isWalletOnly 
                ? 'Your refund is being credited back to your KureMedi wallet. This usually completes instantly.'
                : 'We have received your refund request. Please allow 5-7 business days for the funds to reach your source.',
            icon: Clock3,
            theme: 'blue',
            statusLabel: 'Processing',
        };
    }

    return {
        title: 'Refund Initiated',
        message: 'Your refund request has been received and is currently under review.',
        icon: Clock3,
        theme: 'amber',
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
                setError('Missing order ID.');
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const data = await api.getOrderTracking(orderId);
                if (data?.order && !cancelled) {
                    setOrder(data.order);
                    return;
                }
                setError('Refund details not found.');
            } catch (loadError) {
                if (!cancelled) setError(loadError?.message || 'Unable to load refund details.');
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
        if (lineItemId) return list.find((item) => String(item.productId) === lineItemId || String(item.id) === lineItemId) || list[0];
        return list.find(item => item.isCancelled) || list[0];
    }, [lineItemId, order]);

    const refundStatus = String(selectedItem?.refundStatus || order?.refundStatus || 'pending').toLowerCase();
    const refundGatewayStatus = String(selectedItem?.refundGatewayStatus || order?.refundGatewayStatus || '').toLowerCase();
    const refundCreditStatus = String(selectedItem?.refundCreditStatus || order?.refundCreditStatus || 'none').toLowerCase();

    const cancelledItems = (order?.items || []).filter(i => i.isCancelled);
    const totalCancelledAmount = cancelledItems.reduce((sum, i) => sum + (Number(i.lineTotal || 0)), 0);

    let refundAmount = 0;
    if (lineItemId) {
        refundAmount = Number(selectedItem?.lineTotal || 0);
    } else if (order?.status === 'CANCELLED') {
        const walletAmount = Number(order?.walletAmount || 0);
        const razorpayAmount = Number(order?.razorpayAmount || 0);
        refundAmount = (walletAmount + razorpayAmount) || Number(order?.payableAmount || 0);
    } else {
        refundAmount = totalCancelledAmount;
    }

    const statusInfo = getRefundStatusInfo(refundStatus, refundGatewayStatus, refundCreditStatus, selectedItem?.refundCreditedAt || order?.refundCreditedAt, order, refundAmount);
    const StatusIcon = statusInfo.icon;
    
    const refundId = selectedItem?.refundId || order?.refundId || "N/A";
    const refundWalletAmount = Number(selectedItem?.refundWalletAmount || order?.refundWalletAmount || 0);
    const refundGatewayAmount = Number(selectedItem?.refundGatewayAmount || order?.refundGatewayAmount || 0);
    const isWalletOnly = refundWalletAmount > 0 && refundGatewayAmount === 0;
    const isSplit = refundWalletAmount > 0 && refundGatewayAmount > 0;
    
    const refundMethod = isWalletOnly ? 'Kure Medi Wallet' : isSplit ? 'Split (Wallet + UPI)' : 'UPI / Bank Transfer';

    const timeline = [
        { key: 'initiated', label: 'Refund Initiated', done: true, time: formatIndianDateTime(order?.createdAt) },
        { key: 'processing', label: 'Verified & Processed', done: refundGatewayStatus === 'processed' || refundStatus === 'completed', hidden: isWalletOnly },
        { key: 'wallet', label: 'Wallet Credited', done: order?.walletRefunded || refundWalletAmount > 0, hidden: !isWalletOnly && !isSplit },
        { key: 'bank', label: 'Sent to Bank', done: refundGatewayStatus === 'processed' || refundCreditStatus === 'credited', hidden: isWalletOnly },
        { key: 'completed', label: 'Refund Completed', done: refundStatus === 'completed' || refundCreditStatus === 'credited' }
    ].filter(s => !s.hidden);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                <div className="text-center">
                    <Loader2 className="mx-auto h-12 w-12 animate-spin text-teal-600 mb-4" />
                    <p className="text-slate-600 font-medium animate-pulse text-lg font-outfit">Synchronizing refund data...</p>
                </div>
            </div>
        );
    }

    const themeColors = {
        emerald: 'from-emerald-500 to-teal-600 text-emerald-600 bg-emerald-50 border-emerald-100 shadow-emerald-100/50',
        blue: 'from-blue-500 to-indigo-600 text-blue-600 bg-blue-50 border-blue-100 shadow-blue-100/50',
        amber: 'from-amber-500 to-orange-600 text-amber-600 bg-amber-50 border-amber-100 shadow-amber-100/50',
        rose: 'from-rose-500 to-red-600 text-rose-600 bg-rose-50 border-rose-100 shadow-rose-100/50',
    }[statusInfo.theme] || 'from-slate-500 to-slate-700 text-slate-600 bg-slate-50 border-slate-100';

    return (
        <main className="min-h-screen bg-[#F8FAFC] font-outfit">
            {/* Elegant Background Decor */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
                <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-teal-50/50 blur-[120px]" />
                <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-blue-50/50 blur-[120px]" />
            </div>

            <div className="relative z-10 mx-auto max-w-4xl px-4 py-8 md:py-12">
                {/* Header Actions */}
                <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/ordered-products"
                            className="p-2.5 rounded-full bg-white shadow-sm border border-slate-200 text-slate-600 hover:text-teal-600 transition-all hover:scale-110"
                        >
                            <ArrowLeft size={20} />
                        </Link>
                        <div>
                            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Transaction Records</h2>
                            <p className="text-slate-900 font-black">Ref ID: {refundId}</p>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-2xl shadow-sm border border-slate-100">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-sm font-bold text-slate-600 tracking-tight">System Status: Synchronized</span>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="space-y-6">
                    {/* Hero Status Card */}
                    <div className="overflow-hidden rounded-[2.5rem] bg-white border border-slate-100 shadow-xl shadow-slate-200/50">
                        <div className={`h-2 bg-gradient-to-r ${themeColors.split(' ')[0]} ${themeColors.split(' ')[1]}`} />
                        <div className="px-8 py-10 flex flex-col md:flex-row items-start gap-8">
                            <div className={`p-5 rounded-[2rem] bg-gradient-to-br ${themeColors.split(' ')[0]} ${themeColors.split(' ')[1]} text-white shadow-lg ${themeColors.split(' ')[5]}`}>
                                <StatusIcon size={40} strokeWidth={2.5} />
                            </div>
                            <div className="flex-1">
                                <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-3">
                                    {statusInfo.title}
                                </h1>
                                <p className="text-lg text-slate-500 font-medium leading-relaxed max-w-2xl">
                                    {statusInfo.message}
                                </p>
                                
                                {statusInfo.showSupport && (
                                    <Link
                                        href="/support"
                                        className="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-2xl bg-rose-500 text-white font-bold hover:bg-rose-600 transition-all shadow-lg shadow-rose-200 hover:-translate-y-0.5"
                                    >
                                        <Headset size={18} />
                                        Get Priority Support
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Financial Distribution Grid */}
                    <div className="grid md:grid-cols-2 gap-6">
                        {/* Refund Summary Card */}
                        <div className="rounded-[2.5rem] bg-white p-8 border border-slate-100 shadow-lg shadow-slate-200/40 group hover:border-teal-100 transition-all">
                            <div className="flex items-center justify-between mb-8">
                                <div className="p-3 bg-teal-50 rounded-2xl text-teal-600 group-hover:scale-110 transition-transform">
                                    <Banknote size={24} />
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-300">Total Credit</span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-400 mb-1">Total Refund Value</h3>
                            <div className="text-5xl font-black text-slate-900 tracking-tighter mb-4">
                                {formatMoney(refundAmount)}
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-xl w-fit">
                                <ShieldCheck size={14} className="text-teal-500" />
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Secured via Razorpay</span>
                            </div>
                        </div>

                        {/* Distribution Details */}
                        <div className="rounded-[2.5rem] bg-slate-900 p-8 shadow-xl shadow-slate-900/20 text-white relative overflow-hidden group">
                            <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:scale-125 transition-transform duration-700">
                                <CreditCard size={120} />
                            </div>
                            <div className="relative z-10">
                                <div className="flex items-center justify-between mb-8">
                                    <div className="p-3 bg-white/10 rounded-2xl text-white backdrop-blur-md">
                                        <CreditCard size={24} />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/30">Refund Method</span>
                                </div>
                                <h3 className="text-sm font-bold text-white/50 mb-1">Destination Channel</h3>
                                <p className="text-2xl font-black mb-6 tracking-tight">{refundMethod}</p>
                                
                                <div className="space-y-3">
                                    {isSplit ? (
                                        <>
                                            <div className="flex items-center justify-between p-3 bg-white/5 rounded-2xl backdrop-blur-sm border border-white/5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400">
                                                        <Wallet size={16} />
                                                    </div>
                                                    <span className="text-sm font-bold text-white/70">Wallet Portion</span>
                                                </div>
                                                <span className="font-black">{formatMoney(refundWalletAmount)}</span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 bg-white/5 rounded-2xl backdrop-blur-sm border border-white/5">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-400">
                                                        <Banknote size={16} />
                                                    </div>
                                                    <span className="text-sm font-bold text-white/70">Bank Portion</span>
                                                </div>
                                                <span className="font-black">{formatMoney(refundGatewayAmount)}</span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="flex items-center gap-3 p-4 bg-white/5 rounded-2xl border border-white/5">
                                            <Info size={18} className="text-teal-400 shrink-0" />
                                            <p className="text-xs font-medium text-white/60 leading-relaxed">
                                                The refund is being processed to your original payment source. This typically completes within 5-7 business days.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Cancelled Items Detail Card */}
                    <div className="rounded-[2.5rem] bg-white border border-slate-100 shadow-lg shadow-slate-200/40 overflow-hidden">
                        <div className="px-8 py-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/30">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-slate-900 rounded-xl text-white">
                                    <ShoppingBag size={18} />
                                </div>
                                <h2 className="text-lg font-black text-slate-900 tracking-tight">Cancelled Items</h2>
                            </div>
                            <span className="px-4 py-1 rounded-full bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest">
                                {cancelledItems.length} Product{cancelledItems.length !== 1 ? 's' : ''}
                            </span>
                        </div>
                        
                        <div className="p-2">
                            <div className="divide-y divide-slate-50">
                                {cancelledItems.map((item, idx) => (
                                    <div key={idx} className="p-6 flex items-center gap-6 hover:bg-slate-50/50 transition-colors rounded-3xl group">
                                        <div className="w-20 h-20 rounded-2xl bg-slate-100 border border-slate-100 overflow-hidden shrink-0 group-hover:scale-105 transition-transform">
                                            {item.image ? (
                                                <img src={item.image} alt={item.productName} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-slate-300">
                                                    <ShoppingBag size={32} />
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h4 className="text-lg font-black text-slate-900 truncate mb-1">{item.productName || item.name}</h4>
                                            <div className="flex items-center gap-3 text-sm font-bold text-slate-400">
                                                <span>Qty: {item.quantity}</span>
                                                <div className="w-1 h-1 rounded-full bg-slate-200" />
                                                <span>{formatMoney(item.price)} each</span>
                                            </div>
                                            
                                            <div className="mt-3 flex items-center gap-2">
                                                {(Number(item.walletAmountRefunded || 0) > 0 || !isSplit) && (
                                                    <div className="flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 rounded-lg text-[10px] font-black uppercase">
                                                        <Wallet size={12} />
                                                        Wallet Verified
                                                    </div>
                                                )}
                                                {(Number(item.razorpayAmountRefunded || 0) > 0 || (!isSplit && !isWalletOnly)) && (
                                                    <div className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-[10px] font-black uppercase">
                                                        <Banknote size={12} />
                                                        UPI Synchronized
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <div className="text-xl font-black text-slate-900 tracking-tighter">
                                                {formatMoney(item.lineTotal || (item.price * item.quantity))}
                                            </div>
                                            <div className="text-[10px] font-black text-emerald-500 uppercase tracking-widest flex items-center justify-end gap-1 mt-1">
                                                <CheckCircle2 size={12} />
                                                Refunded
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Progress Timeline Section */}
                    <div className="rounded-[2.5rem] bg-white border border-slate-100 shadow-lg shadow-slate-200/40 p-8 md:p-10">
                        <div className="flex items-center justify-between mb-12">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 bg-teal-50 rounded-2xl text-teal-600">
                                    <Clock3 size={20} />
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Timeline</h2>
                            </div>
                            <Link href="/help/refunds" className="text-sm font-bold text-teal-600 hover:underline flex items-center gap-1">
                                <HelpCircle size={16} />
                                Policy
                            </Link>
                        </div>

                        <div className="relative">
                            <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-slate-100" />
                            <div className="space-y-12">
                                {timeline.map((step, idx) => (
                                    <div key={idx} className="relative flex gap-8 pl-14 group">
                                        <div className={`absolute left-0 w-12 h-12 rounded-2xl flex items-center justify-center z-10 transition-all duration-500 shadow-lg ${
                                            step.done 
                                            ? 'bg-teal-600 text-white scale-110 shadow-teal-200' 
                                            : 'bg-white border-2 border-slate-100 text-slate-300'
                                        }`}>
                                            {step.done ? <Check size={20} strokeWidth={3} /> : <div className="w-2 h-2 rounded-full bg-slate-300" />}
                                        </div>
                                        
                                        <div className="flex-1 pt-1">
                                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-2">
                                                <h4 className={`text-xl font-black tracking-tight transition-colors ${step.done ? 'text-slate-900' : 'text-slate-300'}`}>
                                                    {step.label}
                                                </h4>
                                                {step.time && (
                                                    <span className="px-3 py-1 bg-slate-50 rounded-xl text-[10px] font-black text-slate-400 uppercase tracking-widest border border-slate-100">
                                                        {step.time}
                                                    </span>
                                                )}
                                            </div>
                                            <p className={`text-sm font-medium leading-relaxed max-w-xl transition-colors ${step.done ? 'text-slate-500' : 'text-slate-300'}`}>
                                                {step.done 
                                                    ? 'Process successfully completed and verified by KureMedi systems.' 
                                                    : 'The system is awaiting confirmation from the payment gateway.'}
                                            </p>
                                        </div>
                                        
                                        {step.done && (
                                            <div className="hidden md:block">
                                                <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-teal-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <ChevronRight size={20} />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Final Action Bar */}
                    <div className="grid md:grid-cols-2 gap-4 pt-8">
                        <Link
                            href="/ordered-products"
                            className="flex items-center justify-center gap-3 px-8 py-5 rounded-[2rem] bg-slate-900 text-white font-black text-lg transition-all hover:bg-black hover:-translate-y-1 shadow-xl shadow-slate-200 active:scale-95"
                        >
                            Return to Orders
                        </Link>
                        <Link
                            href="/support"
                            className="flex items-center justify-center gap-3 px-8 py-5 rounded-[2rem] bg-white text-slate-900 border-2 border-slate-100 font-black text-lg transition-all hover:bg-slate-50 hover:-translate-y-1 shadow-xl shadow-slate-200 active:scale-95"
                        >
                            <Headset size={20} />
                            Contact Support
                        </Link>
                    </div>
                </div>
            </div>
            
            {/* Global Styles for Outfit Font Support */}
            <style jsx global>{`
                @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap');
                .font-outfit { font-family: 'Outfit', sans-serif; }
            `}</style>
        </main>
    );
}
