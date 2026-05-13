"use client";

import React, { useState, useEffect } from "react";
import { ArrowLeft, FileText, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { useContextApi } from "../../hooks/useContextApi";
import RazorpayRefundSection from "./RazorpayRefundSection";
import WalletPaymentSection from "./WalletPaymentSection";
import { ADMIN_API_BASE_URL } from "../../lib/baseUrl";

const STATUS_OPTIONS = [
    "PLACED",
    "CONFIRMED",
    "DISPATCHED",
    "DELIVERED",
    "CANCELLED",
    "RETURNED",
];

const STATUS_TRANSITIONS = {
    PLACED: ["CONFIRMED", "CANCELLED"],
    CONFIRMED: ["DISPATCHED", "CANCELLED"],
    DISPATCHED: ["DELIVERED", "RETURNED", "CANCELLED"],
    DELIVERED: ["RETURNED"],
    CANCELLED: [],
    RETURNED: [],
};

const normalizeStatus = (status) => {
    const normalized = String(status || "").toUpperCase();
    if (normalized === "PENDING") return "PLACED";
    if (normalized === "REFUNDED") return "CANCELLED";
    return normalized;
};

const getAllowedStatusOptions = (currentStatus) => {
    const current = normalizeStatus(currentStatus);
    if (!STATUS_OPTIONS.includes(current)) return STATUS_OPTIONS;
    return [current, ...(STATUS_TRANSITIONS[current] || [])];
};

const formatDate = (d) => {
    if (!d) return "-";
    const dt = new Date(d);
    return dt.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatDateTime = (d) => {
    if (!d) return "-";
    const dt = new Date(d);
    return dt.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const shiprocketCancelBadge = (status) => {
    const normalized = String(status || "not_required").toLowerCase();
    if (normalized === "success") return { label: "Cancelled on Shiprocket", className: "bg-green-100 text-green-800" };
    if (normalized === "pending") return { label: "Cancellation Pending", className: "bg-amber-100 text-amber-800" };
    if (normalized === "failed") return { label: "Cancellation Failed", className: "bg-red-100 text-red-800" };
    return { label: "Not Required", className: "bg-gray-100 text-gray-700" };
};

const getRefundLifecycle = (order) => {
    const refundStatus = String(order?.refundStatus || "none").toLowerCase();
    const gatewayStatus = String(order?.refundGatewayStatus || "").toLowerCase();
    const creditStatus = String(order?.refundCreditStatus || "none").toLowerCase();

    if (refundStatus === "failed") {
        return {
            key: "failed",
            label: "Refund Failed",
            description: order?.refundFailureReason || "Unable to process refund",
        };
    }

    const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
    const isWalletOnly = Number(order?.walletAmount || 0) > 0 && Number(order?.razorpayAmount || 0) === 0;
    const isSplit = Number(order?.walletAmount || 0) > 0 && Number(order?.razorpayAmount || 0) > 0;

    // ── Fully completed ──
    if (creditStatus === "credited" || refundStatus === "completed") {
        return {
            key: "credited",
            label: "Refund Successful",
            description: `Amount credited to ${order?.paymentMethod === "ONLINE" ? "customer's bank account" : "wallet"}.`,
        };
    }

    // ── Wallet-only order: wallet has been credited (walletRefunded=true or WALLET- refundId) ──
    if (isWalletOnly && walletDone) {
        return {
            key: "wallet_credited",
            label: "Wallet Credited",
            description: "Amount has been successfully credited back to the customer's wallet.",
        };
    }

    // ── Split payment: wallet portion done, Razorpay still processing ──
    if (isSplit && walletDone && refundStatus === "processing") {
        return {
            key: "partially_credited",
            label: "Wallet Refunded",
            description: "Wallet portion credited successfully. Online payment refund is being processed by the gateway.",
        };
    }

    if (gatewayStatus === "processed" || creditStatus === "pending_credit") {
        return {
            key: "processed",
            label: "Refund Processed",
            description: "Gateway has confirmed the refund. Waiting for bank credit to reach the customer.",
        };
    }

    if (refundStatus === "pending") {
        return {
            key: "pending",
            label: "Refund Pending",
            description: "Refund request has been initiated and is waiting to be processed.",
        };
    }

    return {
        key: "processing",
        label: "Refund Processing",
        description: "Refund request is currently being processed.",
    };
};

/* ---------------- DEFAULT ORDER ---------------- */

const DEFAULT_ORDER = {
    _id: "",
    status: "PLACED",
    createdAt: "",
    paymentMethod: "",
    totalAmt: 0,
    user: {},
    address: {},
    cartItems: [],
};

/* ---------------- COMPONENT ---------------- */

const OrderDetail = () => {
    const {
        setActiveTab,
        selectedOrderId,
        getOrderById,
        updateOrderStatus,
        cancelOrderItem,
        processOrderRefund,
        retryShiprocketCancel,
        generateOrderAwb,
    } = useContextApi();

    const [order, setOrder] = useState(DEFAULT_ORDER);
    const [loading, setLoading] = useState(false);
    const [updating, setUpdating] = useState(false);

    /* -------- FETCH ORDER -------- */
    useEffect(() => {
        if (!selectedOrderId) return;

        const fetchOrder = async () => {
            try {
                setLoading(true);

                const res = await getOrderById(selectedOrderId);
                console.log("✅ Order Data:", res);

                // ✅ IMPORTANT: API returns { data: order }
                const orderData = res?.data;

                if (!orderData) return;

                // normalize address for UI (support both address and shippingAddress)
                const addr = orderData.address || orderData.shippingAddress || {};
                const formattedOrder = {
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                };

                setOrder(formattedOrder);

            } catch (error) {
                console.error("❌ Error fetching order:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchOrder();
    }, [selectedOrderId]);

    /* -------- STATUS UPDATE -------- */
    const handleStatusChange = async (status) => {
        if (!selectedOrderId || !updateOrderStatus) return;
        const nextStatus = normalizeStatus(status);
        const currentStatus = normalizeStatus(order.status);
        const allowedTargets = getAllowedStatusOptions(currentStatus);

        if (!allowedTargets.includes(nextStatus)) {
            toast.error(`Invalid status transition: ${currentStatus} -> ${nextStatus}`);
            return;
        }

        setUpdating(true);
        try {
            const result = await updateOrderStatus(selectedOrderId, "status", nextStatus);
            setOrder((prev) => ({ ...prev, status: nextStatus }));
            if (Array.isArray(result?.warnings) && result.warnings.length > 0) {
                result.warnings.forEach((w) => toast(w));
            } else if (result?.awbMessage) {
                toast(result.awbMessage);
            } else if (result?.awbError) {
                toast.error(result?.awbError?.message || "AWB generation failed");
            } else {
                toast.success("Order status updated");
            }
            const res = await getOrderById(selectedOrderId);
            const orderData = res?.data;
            if (orderData) {
                const addr = orderData.address || orderData.shippingAddress || {};
                setOrder({
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                });
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to update status");
        } finally {
            setUpdating(false);
        }
    };

    const handleProcessRefund = async () => {
        if (!selectedOrderId || !processOrderRefund) return;
        setUpdating(true);
        try {
            const result = await processOrderRefund(selectedOrderId, { force: true });
            toast.success(result?.message || "Refund processed successfully");
            const refreshed = await getOrderById(selectedOrderId);
            const orderData = refreshed?.data;
            if (orderData) {
                const addr = orderData.address || orderData.shippingAddress || {};
                setOrder({
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                });
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to process refund");
        } finally {
            setUpdating(false);
        }
    };

    const handleRetryShiprocketCancel = async () => {
        if (!selectedOrderId || !retryShiprocketCancel) return;
        setUpdating(true);
        try {
            const result = await retryShiprocketCancel(selectedOrderId);
            toast(result?.message || "Shiprocket cancel retried");
            const refreshed = await getOrderById(selectedOrderId);
            const orderData = refreshed?.data;
            if (orderData) {
                const addr = orderData.address || orderData.shippingAddress || {};
                setOrder({
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                });
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to retry shipment cancellation");
        } finally {
            setUpdating(false);
        }
    };

    const handleCancelItem = async (productId, productName) => {
        if (!selectedOrderId || !cancelOrderItem) return;
        if (!window.confirm(`Are you sure you want to cancel ${productName}? This will also trigger a partial refund if paid.`)) return;

        setUpdating(true);
        try {
            const result = await cancelOrderItem(selectedOrderId, productId);
            toast.success(result?.message || "Item cancelled successfully");
            
            // Refresh order data
            const res = await getOrderById(selectedOrderId);
            const orderData = res?.data;
            if (orderData) {
                const addr = orderData.address || orderData.shippingAddress || {};
                setOrder({
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                });
            }
        } catch (error) {
            toast.error(error?.response?.data?.message || "Failed to cancel item");
        } finally {
            setUpdating(false);
        }
    };

    const handleGenerateAwb = async () => {
        if (!selectedOrderId || !generateOrderAwb) return;
        setUpdating(true);
        try {
            const generated = await generateOrderAwb(selectedOrderId, Boolean(order.shiprocketAwb));
            const res = await getOrderById(selectedOrderId);
            const orderData = res?.data;
            if (orderData) {
                const addr = orderData.address || orderData.shippingAddress || {};
                setOrder({
                    ...orderData,
                    address: {
                        name: addr.shopName || orderData.user?.name || "-",
                        phone: addr.phone || orderData.user?.phone || "-",
                        addressLine1: addr.address || addr.addressLine1 || "-",
                        addressLine2: addr.addressLine2 || "",
                        city: addr.city || "",
                        state: addr.state || "",
                        pincode: addr.pincode || "",
                    },
                });
            }
            if (generated?.shiprocket?.awb || res?.data?.shiprocketAwb) {
                toast.success("AWB generated successfully");
            } else if (Array.isArray(generated?.warnings) && generated.warnings.length > 0) {
                toast("AWB generated with warnings. Check label/pickup status.");
            } else {
                toast("AWB request sent. Refresh once more if not visible yet.");
            }
        } catch (error) {
            const message =
                error?.response?.data?.message ||
                error?.response?.data?.shiprocketError?.message ||
                "Failed to generate AWB";
            toast.error(message);
        } finally {
            setUpdating(false);
        }
    };

    const userName =
        order.user?.name ||
        order.user?.phone ||
        "-";

    const address = order.address || {};
    const normalizedPaymentStatus = String(order.paymentStatus || "unpaid").toLowerCase();
    const shiprocketCancelStatus = String(order.shiprocketCancelStatus || "not_required").toLowerCase();
    const shiprocketCancelInfo = shiprocketCancelBadge(shiprocketCancelStatus);
                const refundLifecycle = getRefundLifecycle(order);
    const isRefundProcessing = String(order.refundStatus || "").toLowerCase() === "processing";
    const walletDone = order.walletRefunded || String(order.refundId || "").startsWith("WALLET-");
    const canProcessRefund =
        String(order.status || "").toUpperCase() === "CANCELLED" &&
        ["refund_pending", "paid"].includes(normalizedPaymentStatus) &&
        !isRefundProcessing;
    const statusOptions = getAllowedStatusOptions(order.status);

    if (loading) {
        return <div className="p-6">Loading order details...</div>;
    }

    return (
        <div className="p-6 bg-gray-50 min-h-screen">

            {/* Header */}
            <div className="flex justify-between items-center mb-6">
                <div>
                    <button
                        onClick={() => setActiveTab("All Orders")}
                        className="flex items-center gap-2 text-sm text-gray-600 hover:text-black mb-2"
                    >
                        <ArrowLeft size={16} /> Back
                    </button>

                    <h1 className="text-2xl font-bold text-gray-900">
                        Order Details
                    </h1>

                    <p className="text-gray-500">
                        Order ID: {String(order._id).slice(-8)}
                    </p>
                </div>

                <select
                    value={(order.status || "PLACED").toUpperCase()}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    disabled={updating}
                    className="border rounded-lg px-3 py-2 text-sm bg-white"
                >
                    {statusOptions.map((s) => (
                        <option key={s} value={s}>{s}</option>
                    ))}
                </select>
            </div>

            {/* Top Info */}
            <div className="grid md:grid-cols-3 gap-6 mb-6">

                <Card title="Customer Details">
                    <Info label="Name" value={userName} />
                    <Info label="Phone" value={order.user?.phone || "-"} />
                    <Info label="Email" value={order.user?.email || "-"} />
                    <Info label="Wallet Balance" value={`₹${Number(order.userWalletBalance || 0).toFixed(2)}`} />
                </Card>

                <Card title="Order Info">
                    <Info label="Order Date" value={formatDate(order.createdAt)} />
                    <Info 
                        label="Payment Method" 
                        value={
                            Number(order.walletAmount || 0) > 0 && Number(order.razorpayAmount || 0) > 0 
                                ? "Wallet + UPI (Split)" 
                                : Number(order.walletAmount || 0) > 0
                                    ? "Wallet"
                                    : order.paymentMethod || "—"
                        } 
                    />
                    {Number(order.walletAmount || 0) > 0 && (
                        <Info label="Paid via Wallet" value={`₹${Number(order.walletAmount).toFixed(2)}`} />
                    )}
                    {Number(order.razorpayAmount || 0) > 0 && (
                        <Info label="Paid Online" value={`₹${Number(order.razorpayAmount).toFixed(2)}`} />
                    )}
                    {/* Payment Status */}
                    {(() => {
                        const walletAmt = Number(order.walletAmount || 0);
                        const razorpayAmt = Number(order.razorpayAmount || 0);
                        const walletRefundedAmt = Number(order.walletAmountRefunded || 0);
                        const razorpayRefundedAmt = Number(order.razorpayAmountRefunded || 0);
                        const isSplit = walletAmt > 0 && razorpayAmt > 0;
                        const walletCreditedFlag = Boolean(order.walletRefunded) || walletRefundedAmt >= walletAmt;
                        const creditSt = String(order.refundCreditStatus || "none").toLowerCase();
                        const gatewaySt = String(order.refundGatewayStatus || "").toLowerCase();
                        const refundFailed = String(order.refundStatus || "").toLowerCase() === "failed";
                        if (isSplit && (normalizedPaymentStatus === "refund_pending" || normalizedPaymentStatus === "refunded" || walletRefundedAmt > 0 || razorpayRefundedAmt > 0)) {
                            const bankLabel = creditSt === "credited" || normalizedPaymentStatus === "refunded" ? "Credited to Bank" : creditSt === "pending_credit" || gatewaySt === "processed" ? "Pending (5-7 days)" : razorpayRefundedAmt > 0 ? "Partially Refunded" : "Processing...";
                            const bankColor = creditSt === "credited" || normalizedPaymentStatus === "refunded" ? "text-emerald-700" : creditSt === "pending_credit" ? "text-amber-700" : "text-blue-700";
                            return (
                                <>
                                    <div className="text-sm text-gray-500 mb-1 font-medium">Payment Status</div>
                                    <div className="pl-3 mb-2 space-y-1 border-l-2 border-purple-200">
                                        <div className="flex justify-between text-sm">
                                            <span className="text-purple-700">💜 Wallet Portion</span>
                                            <span className={`font-semibold ${walletRefundedAmt > 0 ? "text-emerald-700" : "text-blue-600"}`}>
                                                {walletRefundedAmt >= walletAmt ? "✓ Fully Credited" : walletRefundedAmt > 0 ? `₹${walletRefundedAmt.toFixed(2)} Credited` : "Pending"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-sm">
                                            <span className="text-teal-700">🏦 Bank (UPI) Portion</span>
                                            <span className={`font-semibold ${bankColor}`}>{bankLabel}</span>
                                        </div>
                                    </div>
                                </>
                            );
                        }
                        let psLabel = "Unpaid";
                        if (normalizedPaymentStatus === "refund_pending") psLabel = refundFailed ? "Refund Failed" : (walletRefundedAmt > 0 ? "Wallet Credited" : "Refund Pending");
                        else if (normalizedPaymentStatus === "refunded") psLabel = "Refunded";
                        else if (normalizedPaymentStatus === "paid") psLabel = "Paid";
                        return <Info label="Payment Status" value={psLabel} />;
                    })()}

                    <Info 
                        label="Grand Total (Active)" 
                        value={`₹${(order.items || order.cartItems || []).filter(item => !item.isCancelled).reduce((sum, item) => sum + (item.lineTotal || (Number(item.price || 0) * Number(item.quantity || 1))), 0).toLocaleString('en-IN')}`} 
                    />
                    <Info label="Total Weight (Calculated)" value={order.totalWeight != null ? `${Number(order.totalWeight).toFixed(3)} kg` : "—"} />
                    <Info label="Status" value={(order.status || "PLACED").toUpperCase()} />

                    {/* Refund Status */}
                    {(() => {
                        const walletAmt = Number(order.walletAmount || 0);
                        const razorpayAmt = Number(order.razorpayAmount || 0);
                        const walletRefundedAmt = Number(order.walletAmountRefunded || 0);
                        const razorpayRefundedAmt = Number(order.razorpayAmountRefunded || 0);
                        const isSplit = walletAmt > 0 && razorpayAmt > 0;
                        const creditSt = String(order.refundCreditStatus || "none").toLowerCase();
                        const gatewaySt = String(order.refundGatewayStatus || "").toLowerCase();
                        const hasCancellations = (order.items || []).some(i => i.isCancelled);

                        if (isSplit && (hasCancellations || walletRefundedAmt > 0 || razorpayRefundedAmt > 0)) {
                            const bankLabel = creditSt === "credited" ? `✓ ₹${razorpayRefundedAmt.toFixed(2)} Credited to Bank` : creditSt === "pending_credit" || gatewaySt === "processed" ? "Pending Credit (5-7 days)" : razorpayRefundedAmt > 0 ? `₹${razorpayRefundedAmt.toFixed(2)} Processing` : "Gateway Processing...";
                            const bankColor = creditSt === "credited" ? "text-emerald-700" : creditSt === "pending_credit" ? "text-amber-700" : "text-blue-700";
                            return (
                                <>
                                    <div className="text-sm text-gray-500 mb-1 font-medium">Refund Status</div>
                                    <div className="pl-3 mb-2 space-y-1 border-l-2 border-teal-200">
                                        <div className="flex justify-between text-sm">
                                            <span className="text-purple-700">💜 Wallet Refund</span>
                                            <span className={`font-semibold ${walletRefundedAmt > 0 ? "text-emerald-700" : "text-blue-600"}`}>
                                                {walletRefundedAmt > 0 ? `✓ ₹${walletRefundedAmt.toFixed(2)} Credited` : "Pending"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-sm">
                                            <span className="text-teal-700">🏦 Bank Refund (UPI)</span>
                                            <span className={`font-semibold ${bankColor}`}>{bankLabel}</span>
                                        </div>
                                    </div>
                                </>
                            );
                        }
                        if (hasCancellations) return <Info label="Refund Status" value={walletRefundedAmt > 0 ? "Partially Refunded" : "Processing"} />;
                        return <Info label="Refund Status" value={refundLifecycle.label} />;
                    })()}

                    {/* Bank Credit Status — human readable, non-split Razorpay only */}
                    {order.refundCreditStatus && order.refundCreditStatus !== "none" && Number(order.razorpayAmount || 0) > 0 && !(Number(order.walletAmount || 0) > 0) && (
                        <Info label="Bank Credit Status" value={
                            String(order.refundCreditStatus).toLowerCase() === "credited" ? "✓ Credited to Bank Account"
                            : String(order.refundCreditStatus).toLowerCase() === "pending_credit" ? "Pending Bank Credit"
                            : String(order.refundCreditStatus).toUpperCase()
                        } />
                    )}

                    {order.refundRequestedAt ? <Info label="Refund Requested" value={formatDateTime(order.refundRequestedAt)} /> : null}

                    {/* Gateway Status — human readable, non-split Razorpay only */}
                    {order.refundGatewayStatus && Number(order.razorpayAmount || 0) > 0 && !(Number(order.walletAmount || 0) > 0) && (
                        <Info label="Gateway Status" value={
                            String(order.refundGatewayStatus).toLowerCase() === "processed" ? "✓ Processed by Razorpay"
                            : String(order.refundGatewayStatus).toLowerCase() === "processing" ? "Processing..."
                            : String(order.refundGatewayStatus).toUpperCase()
                        } />
                    )}

                    {order.refundEstimatedCompletionDate && String(order.refundCreditStatus || "").toLowerCase() !== "credited"
                        ? <Info label="Refund ETA" value={formatDateTime(order.refundEstimatedCompletionDate)} /> : null}
                    {order.refundCreditedAt ? <Info label="Refund Credited At" value={formatDateTime(order.refundCreditedAt)} /> : null}
                    {order.refundId ? <Info label="Refund ID" value={order.refundId} /> : null}
                    {order.refundTime ? <Info label="Refund Time" value={formatDateTime(order.refundTime)} /> : null}
                </Card>

                <Card title="Shipping / Shiprocket">
                    <Info label="Shipment ID (internal)" value={order.shiprocketShipmentId || "—"} />
                    <Info label="Tracking Number (AWB)" value={order.shiprocketAwb || "—"} />
                    <Info label="Courier Name" value={order.shiprocketCourierName || "—"} />
                    <Info label="Shipping Rate" value={order.shiprocketCourierRate != null ? `₹${Number(order.shiprocketCourierRate).toFixed(2)}` : "—"} />
                    <Info label="EDD" value={order.shiprocketEstimatedDeliveryDays != null ? `${order.shiprocketEstimatedDeliveryDays} day${Number(order.shiprocketEstimatedDeliveryDays) === 1 ? "" : "s"}` : "—"} />
                    <Info label="Chargeable Weight" value={order.shiprocketChargeableWeight != null ? `${Number(order.shiprocketChargeableWeight).toFixed(2)} kg` : "—"} />
                    <Info label="Rating" value={order.shiprocketCourierRating != null ? Number(order.shiprocketCourierRating).toFixed(1) : "—"} />
                    <div className="mt-3">
                        <Info label="Shiprocket Cancel Status" value={shiprocketCancelInfo.label} />
                        {shiprocketCancelStatus === "failed" && order.shiprocketCancelError ? (
                            <p className="mt-1 text-xs text-red-600 wrap-break-word">{order.shiprocketCancelError}</p>
                        ) : null}
                        {order.shiprocketCancelAttempts ? (
                            <p className="mt-1 text-xs text-gray-500">
                                Attempts: {order.shiprocketCancelAttempts}
                                {order.shiprocketCancelLastTriedAt ? ` · Last tried ${formatDateTime(order.shiprocketCancelLastTriedAt)}` : ""}
                            </p>
                        ) : null}
                        <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${shiprocketCancelInfo.className}`}>
                            {shiprocketCancelInfo.label}
                        </span>
                    </div>
                    {order.shiprocketAwb && order.trackingUrl ? (
                        <a
                            href={order.trackingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline mt-2"
                        >
                            <ExternalLink size={14} /> Track on Shiprocket (AWB)
                        </a>
                    ) : (
                        <p className="text-xs text-amber-700 mt-2">
                            Tracking link appears after AWB is generated. Shipment ID cannot be tracked on AWB search.
                        </p>
                    )}
                    {(() => {
                        const isCancelled = String(order.status || "").toUpperCase() === "CANCELLED";
                        const isDelivered = String(order.status || "").toUpperCase() === "DELIVERED";
                        const isDisabled = updating || isCancelled || isDelivered;
                        let disabledReason = "";
                        if (isCancelled) disabledReason = "Cannot generate AWB for cancelled orders";
                        else if (isDelivered) disabledReason = "Cannot regenerate AWB for delivered orders";

                        return (
                            <button
                                type="button"
                                onClick={handleGenerateAwb}
                                disabled={isDisabled}
                                title={disabledReason}
                                className={`mt-2 inline-flex items-center rounded-md px-3 py-1.5 text-xs font-medium text-white ${isDisabled ? "bg-gray-400 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"}`}
                            >
                                {updating ? "Generating..." : order.shiprocketAwb ? "Regenerate AWB" : (normalizeStatus(order.status) === "CONFIRMED" ? "Dispatch Order" : "Generate AWB")}
                            </button>
                        );
                    })()}
                    {order.shiprocketLabelUrl ? (
                        <a
                            href={order.shiprocketLabelUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 text-sm text-green-600 hover:underline mt-2"
                        >
                            <FileText size={14} /> Download label
                        </a>
                    ) : order.shiprocketAwb ? (
                        <p className="text-xs text-gray-500 mt-2">Label generated with AWB; re-dispatch to get link.</p>
                    ) : null}
                    {String(order.status || "").toUpperCase() === "CANCELLED" &&
                        String(order.shiprocketCancelStatus || "").toLowerCase() === "failed" ? (
                        <button
                            type="button"
                            onClick={handleRetryShiprocketCancel}
                            disabled={updating}
                            className="mt-2 inline-flex items-center rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-60"
                        >
                            Retry Shiprocket Cancel
                        </button>
                    ) : null}
                </Card>

                {/* Refund Timeline Card - Show when order is cancelled */}
                {String(order.status || "").toUpperCase() === "CANCELLED" && normalizedPaymentStatus !== "unpaid" ? (
                    <Card title="Refund Timeline">
                        {(() => {
                            const walletAmt = Number(order.walletAmount || 0);
                            const razorpayAmt = Number(order.razorpayAmount || 0);
                            const isSplit = walletAmt > 0 && razorpayAmt > 0;
                            const walletCredited = Boolean(order.walletRefunded) || (String(order.refundId || "").startsWith("WALLET-") && String(order.refundCreditStatus || "").toLowerCase() === "credited");
                            const creditSt = String(order.refundCreditStatus || "none").toLowerCase();
                            const gatewaySt = String(order.refundGatewayStatus || "").toLowerCase();
                            const refundFailed = String(order.refundStatus || "").toLowerCase() === "failed";

                            if (isSplit) {
                                return (
                                    <div className="space-y-4">
                                        {/* Wallet Timeline */}
                                        {walletCredited ? (
                                            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-emerald-600 font-bold text-xl mt-0.5">✓</div>
                                                    <div>
                                                        <p className="font-semibold text-emerald-900">Wallet Portion Refunded</p>
                                                        <p className="text-sm text-emerald-700 mt-1">₹{walletAmt.toFixed(2)} has been credited to user's wallet.</p>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-blue-600 font-bold text-xl animate-pulse mt-0.5">⟳</div>
                                                    <div>
                                                        <p className="font-semibold text-blue-900">Wallet Refund Processing</p>
                                                        <p className="text-sm text-blue-700 mt-1">₹{walletAmt.toFixed(2)} is being processed for wallet credit.</p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Bank Timeline */}
                                        {creditSt === "credited" ? (
                                            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-emerald-600 font-bold text-xl mt-0.5">✓</div>
                                                    <div>
                                                        <p className="font-semibold text-emerald-900">Bank (UPI) Refund Successful</p>
                                                        <p className="text-sm text-emerald-700 mt-1">₹{razorpayAmt.toFixed(2)} credited to customer's bank account.</p>
                                                        {order.refundCreditedAt && <p className="text-xs text-emerald-600 mt-1">Credited on {formatDate(order.refundCreditedAt)}</p>}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : creditSt === "pending_credit" || gatewaySt === "processed" ? (
                                            <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-blue-600 font-bold text-xl mt-0.5">⟳</div>
                                                    <div>
                                                        <p className="font-semibold text-blue-900">Bank Refund Processed (Pending Credit)</p>
                                                        <p className="text-sm text-blue-700 mt-1">Gateway processed ₹{razorpayAmt.toFixed(2)}. Final bank credit is in progress.</p>
                                                        {order.refundEstimatedCompletionDate && <p className="text-xs text-blue-600 mt-2">Bank Reference Available. Typically reflects within 24-48 hours if not instant.</p>}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : refundFailed ? (
                                            <div className="rounded-lg bg-red-50 border border-red-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-red-600 font-bold text-xl mt-0.5">⚠</div>
                                                    <div>
                                                        <p className="font-semibold text-red-900">Bank Refund Failed</p>
                                                        <p className="text-sm text-red-700 mt-1 font-medium">{order.refundFailureReason || (typeof order.refundError === 'string' ? order.refundError : null) || "Unable to process bank refund."}</p>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : String(order.refundStatus || "").toLowerCase() === "processing" ? (
                                            <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-blue-600 font-bold text-xl animate-pulse mt-0.5">⟳</div>
                                                    <div>
                                                        <p className="font-semibold text-blue-900">Bank Refund Processing</p>
                                                        <p className="text-sm text-blue-700 mt-1">Refund of ₹{razorpayAmt.toFixed(2)} is being processed by gateway.</p>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="text-amber-600 font-bold text-lg mt-1">⧗</div>
                                                    <div>
                                                        <p className="font-semibold text-amber-900">Bank Refund Pending</p>
                                                        <p className="text-sm text-amber-700 mt-1">Refund request for ₹{razorpayAmt.toFixed(2)} is queued.</p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            // Single Payment Methods Fallback (existing logic)
                            return (
                                <div className="space-y-3">
                                    {refundLifecycle.key === "credited" ? (
                                        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-emerald-600 font-bold text-xl mt-0.5">✓</div>
                                                <div>
                                                    <p className="font-semibold text-emerald-900">Refund Successful</p>
                                                    <p className="text-sm text-emerald-700 mt-1">
                                                        Amount credited to {order.paymentMethod === "ONLINE" ? "customer's bank account" : "wallet"} on {formatDate(order.refundCreditedAt || order.refundAt)}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : refundLifecycle.key === "processed" ? (
                                        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-blue-600 font-bold text-xl mt-0.5">⟳</div>
                                                <div>
                                                    <p className="font-semibold text-blue-900">Refund Processed</p>
                                                    <p className="text-sm text-blue-700 mt-1">Gateway has confirmed the refund.</p>
                                                    <p className="text-xs text-blue-600 mt-2">Final bank credit in progress. Usually reflects instantly for UPI or within 2-3 working days for cards.</p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : refundLifecycle.key === "processing" ? (
                                        <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-blue-600 font-bold text-xl animate-pulse mt-0.5">⟳</div>
                                                <div>
                                                    <p className="font-semibold text-blue-900">Refund Processing</p>
                                                    <p className="text-sm text-blue-700 mt-1">Refund initiated on {formatDate(order.refundRequestedAt)}</p>
                                                    <p className="text-xs text-blue-600 mt-2">Estimated completion: {formatDate(order.refundEstimatedCompletionDate)}</p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : refundLifecycle.key === "pending" ? (
                                        <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-amber-600 font-bold text-lg mt-1">⧗</div>
                                                <div>
                                                    <p className="font-semibold text-amber-900">Refund Pending</p>
                                                    <p className="text-sm text-amber-700 font-medium mt-2">Refund request is queued for processing.</p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : order.refundStatus === "failed" ? (
                                        <div className="rounded-lg bg-red-50 border border-red-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-red-600 font-bold text-xl mt-0.5">⚠</div>
                                                <div>
                                                    <p className="font-semibold text-red-900">Refund Failed</p>
                                                    <p className="text-sm text-red-700 mt-1 font-medium">{order.refundFailureReason || (typeof order.refundError === 'string' ? order.refundError : null) || "Unable to process refund"}</p>
                                                    {order.refundRetryCount > 0 && <p className="text-xs text-red-600 mt-2">Retry count: {order.refundRetryCount}</p>}
                                                </div>
                                            </div>
                                        </div>
                                    ) : refundLifecycle.key === "wallet_credited" ? (
                                        <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
                                            <div className="flex items-start gap-2">
                                                <div className="text-emerald-600 font-bold text-xl mt-0.5">✓</div>
                                                <div>
                                                    <p className="font-semibold text-emerald-900">Wallet Refunded</p>
                                                    <p className="text-sm text-emerald-700 mt-1">Amount has been credited to user's wallet.</p>
                                                </div>
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            );
                        })()}
                    </Card>
                ) : null}

                <Card title="Refund Management">
                    {(() => {
                        const walletAmt = Number(order.walletAmount || 0);
                        const razorpayAmt = Number(order.razorpayAmount || 0);
                        const isSplit = walletAmt > 0 && razorpayAmt > 0;
                        const walletCredited = Boolean(order.walletRefunded) || (String(order.refundId || "").startsWith("WALLET-") && String(order.refundCreditStatus || "").toLowerCase() === "credited");
                        const isWalletOnlyOrder = walletAmt > 0 && razorpayAmt === 0;
                        const isWalletRefundId = String(order.refundId || "").startsWith("WALLET-");
                        const refundFailed = String(order.refundStatus || "").toLowerCase() === "failed";

                        if (isSplit) {
                            return (
                                <div className="space-y-4">
                                    <div className={walletCredited ? "rounded-lg bg-emerald-50 border border-emerald-200 p-4" : "rounded-lg bg-blue-50 border border-blue-200 p-4"}>
                                        <div className="flex items-start gap-3">
                                            <div className={`font-bold text-xl mt-0.5 ${walletCredited ? "text-emerald-600" : "text-blue-600 animate-pulse"}`}>{walletCredited ? "✓" : "⟳"}</div>
                                            <div>
                                                <p className={`font-semibold ${walletCredited ? "text-emerald-900" : "text-blue-900"}`}>{walletCredited ? "Wallet Refund Complete" : "Wallet Refund In Progress"}</p>
                                                <p className={`text-sm mt-1 ${walletCredited ? "text-emerald-700" : "text-blue-700"}`}>
                                                    ₹{walletAmt.toFixed(2)} {walletCredited ? "credited back to the customer's wallet." : "is being credited to wallet."}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="p-4 border border-gray-200 rounded-lg bg-gray-50">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="font-semibold text-gray-900">Bank (UPI) Refund Management</p>
                                                <p className="text-sm text-gray-600 mt-1">₹{razorpayAmt.toFixed(2)} Online Payment</p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleProcessRefund}
                                                disabled={updating || !canProcessRefund}
                                                className={`inline-flex items-center rounded-md px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-60 ${
                                                    refundFailed ? "bg-rose-600 hover:bg-rose-700"
                                                    : isRefundProcessing ? "bg-amber-500"
                                                    : "bg-emerald-600 hover:bg-emerald-700"
                                                }`}
                                            >
                                                {normalizedPaymentStatus === "refunded" ? "Refunded"
                                                    : refundFailed ? "Retry Bank Refund"
                                                    : isRefundProcessing ? "Processing..."
                                                    : "Process Bank Refund"}
                                            </button>
                                        </div>
                                        {refundFailed && (order.refundFailureReason || order.refundError) && <p className="text-xs text-rose-600 mt-2 font-medium">Error: {order.refundFailureReason || (typeof order.refundError === 'string' ? order.refundError : null)}</p>}
                                    </div>
                                </div>
                            );
                        }

                        // ── Wallet-only order in processing state ──
                        if (isWalletOnlyOrder && isWalletRefundId && !walletCredited) {
                            return (
                                <div className="space-y-3">
                                    <Info label="Payment Status" value="Wallet Refund Processing" />
                                    <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 flex items-start gap-3">
                                        <div className="text-blue-600 font-bold text-xl animate-pulse mt-0.5">⟳</div>
                                        <div>
                                            <p className="font-semibold text-blue-900">Wallet Refund In Progress</p>
                                            <p className="text-sm text-blue-700 mt-1">
                                                ₹{Number(order.walletAmount || 0).toFixed(2)} is being credited to the customer's wallet.
                                            </p>
                                            <p className="text-xs text-blue-600 mt-1 font-mono">{order.refundId}</p>
                                        </div>
                                    </div>
                                </div>
                            );
                        }

                        // ── Wallet credited: show success banner, no button ──
                        if (walletCredited && isWalletOnlyOrder) {
                            return (
                                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                                    <div className="text-emerald-600 font-bold text-xl mt-0.5">✓</div>
                                    <div>
                                        <p className="font-semibold text-emerald-900">Wallet Refund Complete</p>
                                        <p className="text-sm text-emerald-700 mt-1">
                                            ₹{Number(order.walletAmount || 0).toFixed(2)} has been credited back to the customer's wallet.
                                        </p>
                                        <p className="text-xs text-emerald-600 mt-1 font-mono">{order.refundId}</p>
                                    </div>
                                </div>
                            );
                        }

                        // ── Default: standard refund management (Razorpay / COD) ──
                        const paymentStatusLabel = refundFailed
                            ? "Refund Failed"
                            : normalizedPaymentStatus === "refund_pending"
                                ? "Refund Pending"
                                : normalizedPaymentStatus === "refunded"
                                    ? "Refunded"
                                    : normalizedPaymentStatus === "paid"
                                        ? "Paid"
                                        : "Unpaid";

                        return (
                            <>
                                <Info label="Payment Status" value={paymentStatusLabel} />
                                <button
                                    type="button"
                                    onClick={handleProcessRefund}
                                    disabled={updating || !canProcessRefund}
                                    className={`mt-2 inline-flex items-center rounded-md px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:opacity-60 ${
                                        refundFailed
                                            ? "bg-rose-600 hover:bg-rose-700"
                                            : isRefundProcessing
                                                ? "bg-amber-500"
                                                : "bg-emerald-600 hover:bg-emerald-700"
                                    }`}
                                >
                                    {normalizedPaymentStatus === "refunded"
                                        ? "Refunded"
                                        : refundFailed
                                            ? "Retry Refund"
                                            : isRefundProcessing
                                                ? "Refund Processing..."
                                                : "Process Refund"}
                                </button>
                                {!canProcessRefund && normalizedPaymentStatus !== "refunded" ? (
                                    <p className="text-xs text-gray-500 mt-2">
                                        Refund is available only for cancelled paid orders.
                                    </p>
                                ) : null}
                            </>
                        );
                    })()}
                </Card>

                <Card title="Shipping Address">
                    <p className="text-sm text-gray-700 leading-relaxed">
                        <span className="font-semibold">{address.name}</span><br />
                        {address.phone}<br />
                        {address.addressLine1}<br />
                        {address.addressLine2 ? <>{address.addressLine2}<br /></> : null}
                        {address.city}, {address.state} - <span className="font-bold">{address.pincode}</span>
                    </p>
                </Card>

            </div>

            {/* Items Table */}
            <div className="bg-white rounded-xl shadow overflow-hidden">
                <div className="p-4 border-b bg-gray-50 flex justify-between items-center">
                    <h3 className="font-semibold text-gray-900 text-lg">Order Items</h3>
                    <div className="text-sm text-gray-500">
                        Total weight: <span className="font-bold text-gray-900">{order.totalWeight != null ? `${Number(order.totalWeight).toFixed(2)} kg` : "—"}</span>
                    </div>
                </div>
                <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-600 border-b">
                        <tr>
                            <th className="p-4 text-left font-semibold">Product</th>
                            <th className="p-4 text-center font-semibold">Qty</th>
                            <th className="p-4 text-center font-semibold">Weight (Unit)</th>
                            <th className="p-4 text-center font-semibold">Status</th>
                            <th className="p-4 text-right font-semibold">Price</th>
                            <th className="p-4 text-right font-semibold">Subtotal</th>
                            <th className="p-4 text-center font-semibold">Action</th>
                        </tr>
                    </thead>

                    <tbody>
                        {(order.items && order.items.length > 0 ? order.items : order.cartItems)?.map((item, i) => {
                            const unitWeight = item.weight != null ? Number(item.weight) : null;
                            const qty = Number(item.quantity || 1);
                            const totalWeight = unitWeight != null ? unitWeight * qty : null;
                            const price = Number(item.price || 0);
                            const subtotal = item.lineTotal || (price * qty);
                            const itemStatus = String(item.status || "PLACED").toUpperCase();
                            const isItemCancelled = item.isCancelled || itemStatus === "CANCELLED";
                            const orderStatus = String(order.status || "PLACED").toUpperCase();
                            const canCancelItem = !isItemCancelled && ["PLACED", "CONFIRMED"].includes(orderStatus);

                            return (
                                <tr key={i} className={`border-t hover:bg-gray-50 transition-colors ${isItemCancelled ? "bg-gray-50 opacity-60" : ""}`}>
                                    <td className="p-4">
                                        <div className="font-medium text-gray-900">{item.productName || item.name || "Unknown Product"}</div>
                                        {isItemCancelled && <span className="text-xs text-red-600 font-medium">Cancelled</span>}
                                    </td>
                                    <td className="p-4 text-center">{qty}</td>
                                    <td className="p-4 text-center text-gray-500">
                                        <div className="text-xs">Unit: {unitWeight != null ? `${unitWeight.toFixed(3)} kg` : "—"}</div>
                                        <div className="font-medium">Total: {totalWeight != null ? `${totalWeight.toFixed(3)} kg` : "—"}</div>
                                    </td>
                                    <td className="p-4 text-center">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            isItemCancelled ? "bg-red-100 text-red-700" : "bg-blue-100 text-blue-700"
                                        }`}>
                                            {itemStatus}
                                        </span>
                                    </td>
                                    <td className="p-4 text-right text-gray-600">₹{price.toLocaleString('en-IN')}</td>
                                    <td className="p-4 text-right font-bold text-gray-900">
                                        ₹{subtotal.toLocaleString('en-IN')}
                                    </td>
                                    <td className="p-4 text-center">
                                        {canCancelItem ? (
                                            <button
                                                onClick={() => handleCancelItem(item.product?._id || item.product || item._id, item.productName || item.name)}
                                                disabled={updating}
                                                className="text-xs text-red-600 hover:text-red-800 font-medium px-2 py-1 border border-red-200 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
                                            >
                                                Cancel
                                            </button>
                                        ) : isItemCancelled ? (
                                            <span className="text-xs text-gray-400">Cancelled</span>
                                        ) : (
                                            <span className="text-xs text-gray-400">—</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                <div className="flex justify-end p-4 border-t">
                    <div className="text-right">
                        <p className="text-gray-500 text-sm">Grand Total</p>
                        <p className="text-xl font-bold">
                            ₹{(order.items || order.cartItems || []).reduce((sum, item) => sum + (item.lineTotal || (Number(item.price || 0) * Number(item.quantity || 1))), 0).toLocaleString('en-IN')}
                        </p>
                    </div>
                </div>
            </div>

            {/* Wallet Payment Section */}
            {Number(order.walletAmount || 0) > 0 && (
                <div className="mt-6">
                    <WalletPaymentSection order={order} />
                </div>
            )}

            {/* Razorpay Refund Section */}
            <div className="mt-6">
                <RazorpayRefundSection 
                    orderId={selectedOrderId} 
                    baseURL={ADMIN_API_BASE_URL}
                    order={order}
                />
            </div>
        </div>
    );
};

/* ---------------- UI COMPONENTS ---------------- */

const Card = ({ title, children }) => (
    <div className="bg-white rounded-xl shadow p-5">
        <h3 className="font-semibold text-gray-900 mb-3">{title}</h3>
        {children}
    </div>
);

const Info = ({ label, value }) => (
    <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-500">{label}</span>
        <span className="font-medium text-gray-800">{value}</span>
    </div>
);

export default OrderDetail;