"use client";

import React, { useState, useEffect } from "react";
import { ArrowLeft, FileText, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { useContextApi } from "../../hooks/useContextApi";
import RazorpayRefundSection from "./RazorpayRefundSection";
import WalletPaymentSection from "./WalletPaymentSection";
import PaymentTimelineSection from "./PaymentTimelineSection";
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
    const hasCancelledItems = (order.items || []).some(i => i.isCancelled || String(i.status).toUpperCase() === 'CANCELLED') || 
                             (order.cartItems || []).some(i => i.isCancelled || String(i.status).toUpperCase() === 'CANCELLED');
    const canProcessRefund =
        (String(order.status || "").toUpperCase() === "CANCELLED" || hasCancelledItems) &&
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
                    <Info label="Order Status" value={(order.status || "PLACED").toUpperCase()} />
                    <Info label="Payment Status" value={(order.paymentStatus || "unpaid").toUpperCase()} />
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
                        <Info label="Paid Online (UPI)" value={`₹${Number(order.razorpayAmount).toFixed(2)}`} />
                    )}
                    <div className="border-t border-gray-100 my-2" />
                    <Info
                        label="Total Items"
                        value={`${(order.items || order.cartItems || []).length} item(s)`}
                    />
                    <Info
                        label="Active Items"
                        value={`${(order.items || order.cartItems || []).filter(i => !i.isCancelled).length} item(s)`}
                    />
                    <Info
                        label="Grand Total (Active)"
                        value={`₹${(order.items || order.cartItems || []).filter(i => !i.isCancelled).reduce((sum, i) => sum + (i.lineTotal || (Number(i.price || 0) * Number(i.quantity || 1))), 0).toLocaleString("en-IN")}`}
                    />
                    <Info
                        label="Total Weight"
                        value={order.totalWeight != null ? `${Number(order.totalWeight).toFixed(3)} kg` : "—"}
                    />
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
                </Card>

                <Card title="Refund & Payment Tracking">
                    <WalletPaymentSection 
                        order={order} 
                        onProcessRefund={handleProcessRefund}
                        isUpdating={updating}
                        canProcessRefund={canProcessRefund}
                    />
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
                                        {isItemCancelled && (
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold uppercase">Cancelled</span>
                                                {Number(item.razorpayAmountRefunded || 0) > 0 && (
                                                    <span className="text-[10px] bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded font-bold uppercase border border-teal-100">🏦 Bank: ₹{Number(item.razorpayAmountRefunded).toFixed(2)}</span>
                                                )}
                                                {Number(item.walletAmountRefunded || 0) > 0 && (
                                                    <span className="text-[10px] bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded font-bold uppercase border border-purple-100">💜 Wallet: ₹{Number(item.walletAmountRefunded).toFixed(2)}</span>
                                                )}
                                            </div>
                                        )}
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

                <div className="flex justify-end p-4 border-t bg-gray-50/50">
                    <div className="text-right">
                        <p className="text-gray-500 text-xs font-medium uppercase tracking-wider">Grand Total (Active Items)</p>
                        <p className="text-2xl font-black text-gray-900">
                            ₹{(order.items || order.cartItems || []).filter(it => !it.isCancelled).reduce((sum, item) => sum + (item.lineTotal || (Number(item.price || 0) * Number(item.quantity || 1))), 0).toLocaleString('en-IN')}
                        </p>
                    </div>
                </div>
            </div>

            {/* Refund Operations Card moved to sidebar unified tracker */}

            {/* Razorpay Refund Section */}
            <div className="mt-6 grid md:grid-cols-2 gap-6">
                <div>
                    <RazorpayRefundSection 
                        orderId={selectedOrderId} 
                        baseURL={ADMIN_API_BASE_URL}
                        order={order}
                    />
                </div>
                <div>
                    <Card title="Order Audit Logs">
                        <PaymentTimelineSection timeline={order.paymentTimeline} />
                    </Card>
                </div>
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