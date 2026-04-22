'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ArrowLeft, Banknote, CalendarDays, CircleCheckBig, CircleDotDashed, Clock3, CreditCard, Headset, Loader2, ReceiptText } from 'lucide-react';
import * as api from '@/api';
import { flattenOrderedProducts, formatOrderNumber } from '@/utils/orders';

const formatMoney = (value) =>
    `₹ ${Number(value || 0).toLocaleString('en-IN', {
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

function getRefundLabel(status) {
    const normalized = String(status || 'pending').toLowerCase();
    if (normalized === 'completed') return 'Refund Processed';
    if (normalized === 'failed') return 'Refund Failed';
    if (normalized === 'processing') return 'Refund Processing';
    return 'Refund Initiated';
}

export default function RefundPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const orderId = String(params?.orderId || '').trim();
    const lineItemId = String(searchParams?.get('lineItem') || '').trim();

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
                let foundOrder = null;
                let skip = 0;
                const limit = 25;
                let total = 0;
                let scanned = 0;

                while (!foundOrder && (scanned === 0 || scanned < total) && skip <= 500) {
                    const payload = await api.getMyOrders({ limit, skip });
                    const orders = Array.isArray(payload)
                        ? payload
                        : Array.isArray(payload?.orders)
                            ? payload.orders
                            : [];

                    total = Array.isArray(payload)
                        ? Math.max(orders.length, total)
                        : Number(payload?.total || orders.length || total);

                    foundOrder = orders.find((entry) => String(entry?._id || '') === orderId) || null;
                    scanned += orders.length;
                    skip += limit;

                    if (!orders.length) break;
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
            const exact = list.find((item) => String(item.id) === lineItemId);
            if (exact) return exact;
        }
        return list[0] || null;
    }, [lineItemId, order]);

    const refundStatus = String(selectedItem?.refundStatus || order?.refundStatus || 'pending').toLowerCase();
    const refundAmount =
        Number(selectedItem?.refundGatewayAmount || 0) ||
        Number(order?.refundGatewayAmount || 0) ||
        Number(selectedItem?.lineTotal || 0) ||
        Number(order?.totalAmt || 0);
    const refundMethod = String(order?.paymentMethod || selectedItem?.paymentMethod || 'ONLINE').toUpperCase() === 'ONLINE'
        ? 'UPI (Original Payment)'
        : 'Wallet Credit';
    const processedOn =
        selectedItem?.refundGatewayUpdatedAt ||
        order?.refundGatewayUpdatedAt ||
        selectedItem?.refundTime ||
        order?.refundTime ||
        null;
    const expectedCreditText =
        selectedItem?.refundExpectedCreditStartDate && selectedItem?.refundExpectedCreditEndDate
            ? `${formatIndianDate(selectedItem.refundExpectedCreditStartDate)} - ${formatIndianDate(selectedItem.refundExpectedCreditEndDate)}`
            : 'Within 5-7 working days';

    const refundId =
        selectedItem?.refundId ||
        order?.refundId ||
        `rfnd_${String(orderId).slice(-12)}`;

    const timeline = [
        {
            key: 'initiated',
            label: 'Refund Initiated',
            date: formatIndianDate(selectedItem?.refundRequestedAt || order?.refundRequestedAt || order?.updatedAt || order?.createdAt),
            done: true,
        },
        {
            key: 'processed',
            label: getRefundLabel(refundStatus),
            date: formatIndianDate(processedOn || selectedItem?.refundEstimatedCompletionDate || order?.refundEstimatedCompletionDate),
            done: ['processing', 'completed', 'failed'].includes(refundStatus),
        },
        {
            key: 'credited',
            label: refundStatus === 'completed' ? 'Credits Acknowledged' : 'Credits Acknowledged (Pending)',
            date: expectedCreditText,
            done: refundStatus === 'completed',
        },
    ];

    return (
        <main className="min-h-screen bg-linear-to-b from-emerald-50 via-white to-slate-100 px-4 py-8">
            <div className="mx-auto w-full max-w-4xl">
                <div className="mb-4 flex items-center gap-3 text-slate-700">
                    <button
                        type="button"
                        onClick={() => window.history.back()}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:border-teal-500 hover:text-teal-700"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Back
                    </button>
                    <p className="text-base font-semibold">Refund Page: {refundId}</p>
                </div>

                {loading ? (
                    <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-700" />
                        <p className="mt-3 text-slate-600">Loading refund details...</p>
                    </div>
                ) : error ? (
                    <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
                        <p className="font-semibold">Unable to open refund page</p>
                        <p className="mt-1 text-sm">{error}</p>
                    </div>
                ) : (
                    <section className="overflow-hidden rounded-3xl border border-slate-300 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.10)]">
                        <div className="border-b border-slate-200 bg-slate-50 px-6 py-4">
                            <h1 className="text-3xl font-extrabold text-slate-900">Refund Successful</h1>
                            <p className="mt-1 text-sm text-slate-600">
                                Order #{formatOrderNumber(order?._id)} {selectedItem?.productName ? `| ${selectedItem.productName}` : ''}
                            </p>
                        </div>

                        <div className="space-y-5 px-6 py-5">
                            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                                    <Banknote className="h-4 w-4 text-slate-500" />
                                    <span className="text-sm">Refund Amount</span>
                                    <span className="ml-auto text-sm font-bold">{formatMoney(refundAmount)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                                    <CreditCard className="h-4 w-4 text-slate-500" />
                                    <span className="text-sm">Refund Method</span>
                                    <span className="ml-auto text-sm font-semibold">{refundMethod}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                                    <CalendarDays className="h-4 w-4 text-slate-500" />
                                    <span className="text-sm">Processed On</span>
                                    <span className="ml-auto text-sm font-semibold">{formatIndianDate(processedOn)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-slate-800">
                                    <Clock3 className="h-4 w-4 text-slate-500" />
                                    <span className="text-sm">Expected Credit</span>
                                    <span className="ml-auto text-sm font-semibold">{expectedCreditText}</span>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                                <div className="flex items-center gap-2">
                                    <ReceiptText className="h-4 w-4" />
                                    <span className="font-semibold">Reference ID</span>
                                    <span className="ml-auto font-mono text-xs sm:text-sm">{refundId}</span>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-slate-200 p-4">
                                <h2 className="mb-4 text-base font-bold text-slate-900">Refund Status Timeline</h2>
                                <div className="grid gap-4 sm:grid-cols-3">
                                    {timeline.map((step) => (
                                        <div key={step.key} className="relative rounded-xl border border-slate-200 bg-slate-50 p-3">
                                            <div className="mb-2 flex items-center gap-2">
                                                {step.done ? (
                                                    <CircleCheckBig className="h-4 w-4 text-emerald-600" />
                                                ) : (
                                                    <CircleDotDashed className="h-4 w-4 text-slate-400" />
                                                )}
                                                <p className="text-sm font-semibold text-slate-800">{step.label}</p>
                                            </div>
                                            <p className="text-xs text-slate-600">{step.date}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="grid gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:grid-cols-2">
                            <Link
                                href="/ordered-products"
                                className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
                            >
                                Back to Order
                            </Link>
                            <Link
                                href={`/support?topic=refund&orderId=${encodeURIComponent(orderId)}`}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-semibold text-teal-700 hover:bg-teal-50"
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
