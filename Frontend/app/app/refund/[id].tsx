import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMyOrders, getOrderTracking } from "@/src/api";
import { flattenOrderedProducts, type FlattenedOrderProduct } from "@/src/utils/order";
import { normalizeId } from "@/src/utils/product";

const formatMoney = (value: number | string) =>
    `₹${Number(value || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatIndianDate = (value: string | null) => {
    if (!value) return '-';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '-';
    const day = String(dt.getDate()).padStart(2, '0');
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const year = String(dt.getFullYear());
    return `${day}/${month}/${year}`;
};

const formatIndianDateTime = (value: string | null) => {
    if (!value) return '-';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return '-';
    const options: Intl.DateTimeFormatOptions = {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    };
    return dt.toLocaleDateString('en-IN', options);
};

function getRefundStatusInfo(status: string, gatewayStatus: string, creditStatus: string, order: any) {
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
            icon: 'alert-circle' as any,
            color: '#e11d48', // rose-600
            bgColor: '#fff1f2', // rose-50
            borderColor: '#fecdd3', // rose-200
            statusLabel: 'Refund Failed',
            showSupport: true,
        };
    }

    // ── Wallet-only order credited ──
    if (isWalletOnly && walletDone) {
        return {
            title: 'Wallet Refund Successful',
            message: `₹${walletAmount.toFixed(2)} has been credited back to your Kure Medi wallet.`,
            icon: 'checkmark-circle' as any,
            color: '#059669', // emerald-600
            bgColor: '#ecfdf5', // emerald-50
            borderColor: '#a7f3d0', // emerald-200
            statusLabel: 'Wallet Credited',
        };
    }

    if (normalizedCredit === 'credited' || normalized === 'completed') {
        if (isSplit) {
            return {
                title: 'Refund Successful',
                message: `Wallet portion (${formatMoney(walletAmount)}) credited instantly. UPI portion (${formatMoney(razorpayAmount)}) refunded to bank.`,
                icon: 'checkmark-circle' as any,
                color: '#059669',
                bgColor: '#ecfdf5',
                borderColor: '#a7f3d0',
                statusLabel: 'Credited',
            };
        }
        return {
            title: 'Refund Successful',
            message: 'Your refund has been successfully credited to your bank account.',
            icon: 'checkmark-circle' as any,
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
            icon: 'sync-circle' as any,
            color: '#2563eb', // blue-600
            bgColor: '#eff6ff', // blue-50
            borderColor: '#bfdbfe', // blue-200
            statusLabel: 'Processed',
        };
    }

    // ── Split payment: wallet portion done ──
    if (isSplit && walletDone && normalized === "processing") {
        return {
            title: 'Partial Refund Successful',
            message: 'Wallet portion credited successfully! The remaining amount will reach your bank within 5-7 working days.',
            icon: 'checkmark-circle' as any,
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
            icon: 'time-outline' as any,
            color: '#2563eb',
            bgColor: '#eff6ff',
            borderColor: '#bfdbfe',
            statusLabel: 'Processing',
        };
    }

    return {
        title: 'Refund Initiated',
        message: 'Your refund has been initiated and is being processed. It usually takes 5-7 working days to reach your account.',
        icon: 'time-outline' as any,
        color: '#d97706', // amber-600
        bgColor: '#fffbeb', // amber-50
        borderColor: '#fde68a', // amber-200
        statusLabel: 'Refund Initiated',
    };
}

export default function RefundDetailScreen() {
  const { id, lineItem } = useLocalSearchParams<{ id: string; lineItem?: string }>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<FlattenedOrderProduct | null>(null);
  const [order, setOrder] = useState<any>(null);

  useEffect(() => {
    const loadData = async () => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const data = await getOrderTracking(id);
        if (data?.order) {
          const foundOrder = data.order;
          setOrder(foundOrder);
          const flattened = flattenOrderedProducts([foundOrder]);
          let found = lineItem ? flattened.find(item => item.id === lineItem) : null;
          if (!found) found = flattened.find(item => item.orderId === id);
          setSelectedItem(found || null);
          return;
        }

        const ordersData = await getMyOrders();
        const orders = Array.isArray(ordersData) ? ordersData : (ordersData as any)?.orders || [];
        const foundOrder = orders.find((o: any) => normalizeId(o._id) === id);
        if (foundOrder) {
          setOrder(foundOrder);
          const flattened = flattenOrderedProducts([foundOrder]);
          let found = lineItem ? flattened.find(item => item.id === lineItem) : null;
          if (!found) found = flattened.find(item => item.orderId === id);
          setSelectedItem(found || null);
        } else {
          setError(`Refund details not found for order ${id}.`);
        }
      } catch (err: any) {
        setError(err?.message || "Failed to load refund details.");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, lineItem]);

  const refundStatus = useMemo(() => String(selectedItem?.refundStatus || order?.refundStatus || "pending").toLowerCase(), [selectedItem, order]);
  const refundGatewayStatus = useMemo(() => String(selectedItem?.refundGatewayStatus || order?.refundGatewayStatus || "").toLowerCase(), [selectedItem, order]);
  const refundCreditStatus = useMemo(() => String(selectedItem?.refundCreditStatus || order?.refundCreditStatus || "none").toLowerCase(), [selectedItem, order]);
  
  const statusInfo = useMemo(() => getRefundStatusInfo(refundStatus, refundGatewayStatus, refundCreditStatus, order), [refundStatus, refundGatewayStatus, refundCreditStatus, order]);

  const walletAmount = Number(order?.walletAmount || 0);
  const razorpayAmount = Number(order?.razorpayAmount || 0);
  const walletDone = order?.walletRefunded || String(order?.refundId || "").startsWith("WALLET-");
  const isWalletOnly = walletAmount > 0 && razorpayAmount === 0;
  const isSplit = walletAmount > 0 && razorpayAmount > 0;

  const paymentMethod = order?.paymentMethod || "ONLINE";

  const refundAmountTotal = isSplit ? walletAmount + razorpayAmount : (Number(selectedItem?.refundGatewayAmount) || Number(order?.refundGatewayAmount) || Number(selectedItem?.lineTotal) || Number(order?.totalAmt) || 0);
  
  const refundMethod = useMemo(() => {
    if (isWalletOnly) return "Kure Medi Wallet";
    if (isSplit) return "Wallet + UPI (Split)";
    
    if (order?.razorpayBank) return `UPI (${order.razorpayBank})`;
    if (order?.razorpayVpa) return `UPI (${order.razorpayVpa})`;
    
    return paymentMethod === "ONLINE" ? "UPI (Bank Account)" : paymentMethod;
  }, [isWalletOnly, isSplit, paymentMethod, order?.razorpayBank, order?.razorpayVpa]);

  const expectedCredit = isWalletOnly ? 'Instant (Wallet)' : isSplit ? 'Wallet: Instant | UPI: 5-7 days' : 'Within 5-7 working days';

  const processedOn = selectedItem?.refundCreditedAt || order?.refundCreditedAt || selectedItem?.refundGatewayUpdatedAt || order?.refundGatewayUpdatedAt || selectedItem?.refundTime || order?.refundTime || null;
  const refundInitiatedOn = selectedItem?.refundRequestedAt || order?.refundRequestedAt || order?.updatedAt || order?.createdAt || null;

  const refundId = selectedItem?.refundId || order?.refundId || `rfnd_${String(id).slice(-12)}`;
  const paymentId = order?.razorpayPaymentId || `pay_${String(id).slice(-12)}`;
  const rrn = order?.bankRRN || order?.razorpayRRN || "-";

  const timelineSteps = useMemo(() => {
    const isFailed = refundStatus === 'failed';
    
    // initiated is always done
    const initiatedDone = true;
    
    // wallet part
    const walletPartDone = walletDone || (isWalletOnly && ['processing', 'completed'].includes(refundStatus)) || (isSplit && ['processing', 'completed'].includes(refundStatus));
    
    // gateway processing
    const processingDone = ['processing', 'completed'].includes(refundStatus) || refundGatewayStatus === 'processed' || refundCreditStatus === 'pending_credit' || refundCreditStatus === 'credited';
    
    // gateway processed (confirmed)
    const processedDone = refundGatewayStatus === 'processed' || refundCreditStatus === 'pending_credit' || refundCreditStatus === 'credited';
    
    // bank credit (THE TICK USER WANTS)
    const creditedDone = refundCreditStatus === 'credited';

    const steps = [
        {
            key: 'initiated',
            label: 'Refund Initiated',
            date: formatIndianDateTime(refundInitiatedOn),
            done: initiatedDone,
            status: isFailed ? 'failed' : 'completed',
            icon: isFailed ? 'close' : 'checkmark',
        },
        {
            key: 'wallet',
            label: 'Wallet Credited',
            date: walletDone ? (order?.refundCreditedAt ? formatIndianDateTime(order.refundCreditedAt) : 'Credited') : (isWalletOnly && ['processing', 'completed'].includes(refundStatus) ? 'In Progress...' : (isSplit && ['processing', 'completed'].includes(refundStatus) ? 'Credited' : 'Pending')),
            done: walletPartDone,
            hidden: !isWalletOnly && !isSplit,
            status: isFailed && !walletPartDone ? 'failed' : (walletPartDone ? 'completed' : 'pending'),
            icon: walletPartDone ? 'checkmark' : (isFailed ? 'close' : 'sync'),
        },
        {
            key: 'processing',
            label: isSplit ? 'Gateway Processing (UPI)' : 'Gateway Processing',
            date: 'Takes 3-5 working days',
            done: processingDone,
            hidden: isWalletOnly,
            status: isFailed && !processingDone ? 'failed' : (processingDone ? 'completed' : (initiatedDone ? 'active' : 'pending')),
            icon: processingDone ? 'checkmark' : (isFailed && !processingDone ? 'close' : 'sync'),
        },
        {
            key: 'processed',
            label: 'Refund Processed',
            date: 'Gateway confirmed',
            done: processedDone,
            hidden: isWalletOnly,
            status: isFailed && !processedDone ? 'failed' : (processedDone ? 'completed' : (processingDone ? 'active' : 'pending')),
            icon: processedDone ? 'checkmark' : (isFailed && !processedDone ? 'close' : 'sync'),
        },
        {
            key: 'credited',
            label: isSplit ? 'Amount Credited to Bank' : 'Amount Credited',
            // STRICTLY tick only when credited status is confirmed
            done: creditedDone,
            date: creditedDone ? (order?.refundCreditedAt ? formatIndianDateTime(order.refundCreditedAt) : 'Credited to bank') : 'Within 5-7 working days',
            hidden: isWalletOnly,
            status: isFailed && !creditedDone ? 'failed' : (creditedDone ? 'completed' : (processedDone ? 'active' : 'pending')),
            icon: creditedDone ? 'checkmark' : (isFailed && !creditedDone ? 'close' : 'sync'),
        },
    ];
    return steps.filter(s => !s.hidden);
  }, [refundStatus, refundCreditStatus, refundGatewayStatus, walletDone, isWalletOnly, isSplit, order, refundInitiatedOn]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#0d9488" />
        <Text className="mt-4 text-slate-500 font-medium">Loading refund details...</Text>
      </View>
    );
  }

  if (error || !selectedItem) {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 40 }}>
        <Ionicons name="alert-circle-outline" size={64} color="#ef4444" />
        <Text className="text-xl font-bold text-slate-900 mt-4 text-center">{error || "Refund not found"}</Text>
        <Pressable onPress={() => router.back()} className="mt-8 bg-slate-900 px-10 py-4 rounded-2xl">
          <Text className="text-white font-bold">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      {/* Header Bar */}
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-100">
        <Pressable onPress={() => router.back()} className="flex-row items-center bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          <Ionicons name="arrow-back" size={18} color="#475569" />
          <Text className="text-sm font-bold text-slate-600 ml-1.5">Back</Text>
        </Pressable>
        <Text className="flex-1 text-[10px] font-mono text-slate-400 text-right">rfnd_{String(id).slice(-12)}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        {/* Status Header Card */}
        <View className="m-4 bg-white rounded-[28px] border border-slate-200 shadow-sm overflow-hidden">
          <View className="p-6" style={{ backgroundColor: statusInfo.bgColor }}>
            <View className="flex-row items-start gap-4">
              <View className="w-10 h-10 rounded-full bg-white items-center justify-center shadow-sm">
                 <Ionicons name={statusInfo.icon as any} size={22} color={statusInfo.color} />
              </View>
              <View className="flex-1">
                <Text className="text-2xl font-black text-slate-900 tracking-tight">{statusInfo.title}</Text>
                <Text className="text-xs text-slate-600 mt-1 leading-4 font-medium">{statusInfo.message}</Text>
                <Text className="text-[10px] font-bold text-slate-400 mt-4 uppercase tracking-widest leading-3">
                  Order #{String(order?._id).slice(-8).toUpperCase()} | {selectedItem.productName}
                </Text>
              </View>
            </View>
          </View>

          {/* Destination Details */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Refund Destination</Text>
            
            <View style={styles.detailRow}>
              <View>
                <Text style={styles.detailLabel}>Method</Text>
                <Text style={styles.detailValue}>{refundMethod}</Text>
              </View>
              <Ionicons name="card-outline" size={20} color="#666" />
            </View>

            {order?.razorpayBank && (
              <View style={[styles.detailRow, { marginTop: 12 }]}>
                <View>
                  <Text style={styles.detailLabel}>Bank Name</Text>
                  <Text style={styles.detailValue}>{order.razorpayBank}</Text>
                </View>
                <Ionicons name="business-outline" size={20} color="#666" />
              </View>
            )}

            {order?.razorpayVpa && (
              <View style={[styles.detailRow, { marginTop: 12 }]}>
                <View>
                  <Text style={styles.detailLabel}>UPI ID / VPA</Text>
                  <Text style={styles.detailValue}>{order.razorpayVpa}</Text>
                </View>
                <Ionicons name="phone-portrait-outline" size={20} color="#666" />
              </View>
            )}

            {isSplit && (
              <View style={styles.splitNote}>
                <Ionicons name="information-circle-outline" size={14} color="#007AFF" />
                <Text style={styles.splitNoteText}>
                  Refund will be split between your Wallet and original Payment Source.
                </Text>
              </View>
            )}
          </View>

          {/* Details Table */}
          <View className="p-5 border-t border-slate-100 bg-white">
             <View className="flex-row mb-6">
                <View className="flex-1">
                   <View className="flex-row items-center gap-1.5 mb-1.5">
                      <Ionicons name="cash-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Refund Amount</Text>
                   </View>
                   <Text className="text-xl font-black text-slate-900">{formatMoney(refundAmountTotal)}</Text>
                   {isSplit && (
                      <Text className="text-[9px] text-slate-400 font-bold mt-0.5">
                        ({formatMoney(walletAmount)} + {formatMoney(razorpayAmount)})
                      </Text>
                   )}
                </View>
                <View className="flex-1 pl-4">
                   <View className="flex-row items-center gap-1.5 mb-1.5">
                      <Ionicons name="card-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Method</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-800 leading-tight">{refundMethod}</Text>
                   {isSplit && <Text className="text-[9px] text-slate-400 font-bold">Split Refund</Text>}
                </View>
             </View>

             <View className="flex-row">
                <View className="flex-1">
                   <View className="flex-row items-center gap-1.5 mb-1.5">
                      <Ionicons name="calendar-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Processed</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-800">{formatIndianDate(processedOn)}</Text>
                </View>
                <View className="flex-1 pl-4">
                   <View className="flex-row items-center gap-1.5 mb-1.5">
                      <Ionicons name="time-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Expected</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-800 leading-tight">{expectedCredit}</Text>
                </View>
             </View>
          </View>

          {/* IDs Section */}
          <View className="px-5 py-4 bg-slate-50/50 border-t border-slate-100">
              <View className="flex-row mb-4">
                <View className="flex-1">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Payment ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{isWalletOnly ? "N/A" : paymentId}</Text>
                </View>
                <View className="flex-1 pl-4">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Order ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{String(id).slice(0, 12)}</Text>
                </View>
             </View>
             <View className="flex-row">
                <View className="flex-1">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Refund ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{refundId}</Text>
                </View>
                <View className="flex-1 pl-4">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Bank RRN</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{isWalletOnly ? "-" : rrn}</Text>
                </View>
             </View>
          </View>

          {/* Green/Purple Box */}
          <View className={`m-4 p-4 rounded-2xl border flex-row items-center gap-3 ${isWalletOnly ? 'bg-purple-50 border-purple-100' : 'bg-emerald-50 border-emerald-100'}`}>
              <Ionicons name="receipt-outline" size={20} color={isWalletOnly ? "#9333ea" : "#10b981"} />
              <View>
                <Text className={`text-[10px] font-bold uppercase tracking-widest ${isWalletOnly ? 'text-purple-900' : 'text-emerald-900'}`}>{isWalletOnly ? 'Wallet Refund ID' : 'Reference ID'}</Text>
                <Text className={`text-xs font-mono mt-0.5 ${isWalletOnly ? 'text-purple-700' : 'text-emerald-700'}`}>{refundId}</Text>
              </View>
          </View>
        </View>

        {/* Timeline Section */}
        <View className="mx-4 bg-white rounded-[28px] border border-slate-200 p-6 mb-6">
           <Text className="text-lg font-black text-slate-900 mb-6">Refund Status Timeline</Text>
           
           <View>
              {isSplit ? (
                <>
                  {/* Wallet Section Header */}
                  <View className="flex-row items-center gap-2 mb-4">
                    <Text className="text-[10px] font-black text-purple-600 uppercase tracking-[2px]">💜 Wallet Refund</Text>
                    <View className="flex-1 h-[1px] bg-purple-50" />
                  </View>
                  
                  {/* Initiated & Wallet steps */}
                  {timelineSteps.filter(s => s.key === 'initiated' || s.key === 'wallet').map((step, index, arr) => (
                    <View key={step.key} className="flex-row gap-4">
                       <View className="items-center">
                          <View className={`w-7 h-7 rounded-full items-center justify-center ${step.status === 'completed' ? "bg-emerald-500" : step.status === 'failed' ? 'bg-rose-500' : step.status === 'active' ? 'bg-blue-500' : 'bg-slate-200'}`}>
                             <Ionicons name={step.icon as any} size={16} color="#fff" />
                          </View>
                          {index < arr.length - 1 && (
                            <View className={`w-[2px] h-8 ${step.status === 'completed' ? "bg-emerald-200" : "bg-slate-100"}`} />
                          )}
                       </View>
                       <View className="flex-1 pb-6">
                          <Text className={`text-sm font-bold ${step.status === 'completed' ? "text-slate-900" : step.status === 'active' ? 'text-blue-600' : step.status === 'failed' ? 'text-rose-600' : "text-slate-400"}`}>{step.label}</Text>
                          <Text className="text-xs text-slate-500 mt-1 font-medium">{step.date}</Text>
                       </View>
                    </View>
                  ))}

                  {/* Bank Section Header */}
                  <View className="flex-row items-center gap-2 mt-2 mb-4">
                    <Text className="text-[10px] font-black text-teal-600 uppercase tracking-[2px]">🏦 Bank Transfer</Text>
                    <View className="flex-1 h-[1px] bg-teal-50" />
                  </View>

                  {/* Bank steps */}
                  {timelineSteps.filter(s => s.key === 'processing' || s.key === 'processed' || s.key === 'credited').map((step, index, arr) => (
                    <View key={step.key} className="flex-row gap-4">
                       <View className="items-center">
                          <View className={`w-7 h-7 rounded-full items-center justify-center ${step.status === 'completed' ? "bg-emerald-500" : step.status === 'failed' ? 'bg-rose-500' : step.status === 'active' ? 'bg-blue-500' : 'bg-slate-200'}`}>
                             <Ionicons name={step.icon as any} size={16} color="#fff" />
                          </View>
                          {index < arr.length - 1 && (
                            <View className={`w-[2px] h-8 ${step.status === 'completed' ? "bg-emerald-200" : "bg-slate-100"}`} />
                          )}
                       </View>
                       <View className="flex-1 pb-6">
                          <Text className={`text-sm font-bold ${step.status === 'completed' ? "text-slate-900" : step.status === 'active' ? 'text-blue-600' : step.status === 'failed' ? 'text-rose-600' : "text-slate-400"}`}>{step.label}</Text>
                          <Text className="text-xs text-slate-500 mt-1 font-medium">{step.date}</Text>
                       </View>
                    </View>
                  ))}
                </>
              ) : (
                /* Non-split standard rendering */
                timelineSteps.map((step, index) => (
                  <View key={step.key} className="flex-row gap-4">
                     <View className="items-center">
                        <View className={`w-7 h-7 rounded-full items-center justify-center ${step.status === 'completed' ? "bg-emerald-500" : step.status === 'failed' ? 'bg-rose-500' : step.status === 'active' ? 'bg-blue-500' : 'bg-slate-200'}`}>
                           <Ionicons name={step.icon as any} size={16} color="#fff" />
                        </View>
                        {index < timelineSteps.length - 1 && (
                          <View className={`w-[2px] h-8 ${step.status === 'completed' ? "bg-emerald-200" : "bg-slate-100"}`} />
                        )}
                     </View>
                     <View className="flex-1 pb-6">
                        <Text className={`text-sm font-bold ${step.status === 'completed' ? "text-slate-900" : step.status === 'active' ? 'text-blue-600' : step.status === 'failed' ? 'text-rose-600' : "text-slate-400"}`}>{step.label}</Text>
                        <Text className="text-xs text-slate-500 mt-1 font-medium">{step.date}</Text>
                     </View>
                  </View>
                ))
              )}
           </View>
        </View>

        {/* Action Buttons */}
        <View className="flex-row gap-3 px-4 mt-2">
           <Pressable 
             onPress={() => router.push("/orders")}
             className="flex-1 bg-teal-800 py-4 rounded-[20px] items-center shadow-lg shadow-teal-900/20"
           >
              <Text className="text-white font-bold text-sm uppercase tracking-widest">Back to Orders</Text>
           </Pressable>
           <Pressable 
             onPress={() => router.push("/supports")}
             className="flex-1 bg-white border border-slate-200 py-4 rounded-[20px] items-center flex-row justify-center gap-2"
           >
              <Ionicons name="headset-outline" size={18} color="#0d9488" />
              <Text className="text-teal-700 font-bold text-sm uppercase tracking-widest">Support</Text>
           </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: "#fff",
    padding: 20,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#f1f5f9",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333",
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
  },
  splitNote: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F7FF",
    padding: 8,
    borderRadius: 6,
    marginTop: 16,
  },
  splitNoteText: {
    fontSize: 11,
    color: "#007AFF",
    marginLeft: 6,
    flex: 1,
  },
});
