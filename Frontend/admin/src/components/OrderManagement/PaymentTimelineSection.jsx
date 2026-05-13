"use client";

import React from "react";
import { ShieldCheck, Clock, CheckCircle2, XCircle, Wallet, CreditCard, ArrowRight } from "lucide-react";

const formatDate = (d) => {
    if (!d) return "-";
    return new Date(d).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const PaymentTimelineSection = ({ timeline = [] }) => {
    if (!timeline || timeline.length === 0) return (
        <div className="p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200">
            <p className="text-xs font-medium text-gray-400">No payment events recorded yet.</p>
        </div>
    );

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
                <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <ShieldCheck size={14} className="text-emerald-500" /> Payment & Refund Audit Trail
                </h4>
                <span className="text-[9px] font-bold text-gray-300 bg-gray-50 px-2 py-0.5 rounded-full border">
                    {timeline.length} Events
                </span>
            </div>

            <div className="relative">
                {/* Vertical Line */}
                <div className="absolute left-3 top-2 bottom-2 w-px bg-gray-100" />

                <div className="space-y-6">
                    {timeline.map((evt, idx) => {
                        const isSuccess = evt.status !== 'failed';
                        const Icon = evt.method === 'WALLET' ? Wallet : evt.method === 'RAZORPAY' ? CreditCard : Clock;

                        return (
                            <div key={idx} className="relative pl-10">
                                {/* Dot */}
                                <div className={`absolute left-0 w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white z-10 ${
                                    isSuccess ? 'border-emerald-100 text-emerald-600' : 'border-rose-100 text-rose-600'
                                }`}>
                                    {isSuccess ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                </div>

                                <div className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex justify-between items-start mb-1">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-tighter ${
                                                isSuccess ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                            }`}>
                                                {evt.event.replace(/_/g, ' ')}
                                            </span>
                                            <div className="flex items-center gap-1 text-[10px] text-gray-400 font-bold">
                                                <Icon size={12} />
                                                {evt.method || 'SYSTEM'}
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-mono text-gray-400">{formatDate(evt.timestamp)}</span>
                                    </div>

                                    <p className="text-xs font-bold text-gray-700 leading-snug">{evt.message}</p>
                                    
                                    {(evt.amount > 0 || evt.reference) && (
                                        <div className="mt-3 flex items-center gap-4 pt-3 border-t border-gray-50">
                                            {evt.amount > 0 && (
                                                <div>
                                                    <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Amount</p>
                                                    <p className="text-[11px] font-black text-gray-900">₹{Number(evt.amount).toFixed(2)}</p>
                                                </div>
                                            )}
                                            {evt.reference && (
                                                <div className="flex-1">
                                                    <p className="text-[8px] font-black text-gray-400 uppercase tracking-widest">Ref ID</p>
                                                    <p className="text-[10px] font-mono text-gray-500 truncate">{evt.reference}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default PaymentTimelineSection;
