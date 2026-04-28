import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  Image,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMyOrders, getOrderTracking } from "@/src/api";
import { flattenOrderedProducts, type FlattenedOrderProduct } from "@/src/utils/order";
import { normalizeId } from "@/src/utils/product";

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
        // First attempt: Get order details directly via tracking API
        const data = await getOrderTracking(id);
        if (data?.order) {
          const foundOrder = data.order;
          setOrder(foundOrder);
          
          // Use the items from the direct order object
          const flattened = flattenOrderedProducts([foundOrder]);
          let found = null;
          if (lineItem) {
            found = flattened.find(item => item.id === lineItem);
          }
          if (!found) {
            found = flattened.find(item => item.orderId === id);
          }
          setSelectedItem(found || null);
          return;
        }

        // Fallback: Scan if direct fetch fails
        const ordersData = await getMyOrders();
        const orders = Array.isArray(ordersData) ? ordersData : (ordersData as any)?.orders || [];
        const flattened = flattenOrderedProducts(orders);
        
        const foundOrder = orders.find((o: any) => normalizeId(o._id) === id);
        if (foundOrder) {
          setOrder(foundOrder);
          let found = null;
          if (lineItem) {
            found = flattened.find(item => item.id === lineItem);
          }
          if (!found) {
            found = flattened.find(item => item.orderId === id);
          }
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

  const refundStatus = useMemo(() => {
    return String(selectedItem?.refundStatus || order?.refundStatus || "none").toLowerCase();
  }, [selectedItem, order]);

  const refundGatewayStatus = useMemo(() => {
    return String(selectedItem?.refundGatewayStatus || order?.refundGatewayStatus || "").toLowerCase();
  }, [selectedItem, order]);

  const refundCreditStatus = useMemo(() => {
    return String(selectedItem?.refundCreditStatus || order?.refundCreditStatus || "none").toLowerCase();
  }, [selectedItem, order]);

  const refundAmount = useMemo(() => {
    return (
      Number(selectedItem?.refundGatewayAmount || 0) ||
      Number(order?.refundGatewayAmount || 0) ||
      Number(selectedItem?.lineTotal || 0) ||
      Number(order?.totalAmt || 0)
    );
  }, [selectedItem, order]);

  const statusInfo = useMemo(() => {
    const normalized = refundStatus;
    const normalizedGateway = refundGatewayStatus;
    const normalizedCredit = refundCreditStatus;

    if (normalized === "failed") {
      return {
        title: "Refund Failed",
        message: "Unfortunately, your refund could not be processed. Please contact support.",
        icon: "alert-circle-outline" as any,
        color: "#ef4444",
        bgColor: "#fef2f2",
      };
    }

    if (normalizedCredit === "credited" || normalized === "completed") {
      return {
        title: "Refund Successful",
        message: "Your refund has been successfully credited to your bank account.",
        icon: "checkmark-circle-outline" as any,
        color: "#10b981",
        bgColor: "#f0fdf4",
      };
    }

    if (normalizedGateway === "processed" || normalizedCredit === "pending_credit") {
      return {
        title: "Refund Processed",
        message: "The gateway confirmed your refund. We are waiting for the bank to credit it.",
        icon: "sync-circle-outline" as any,
        color: "#3b82f6",
        bgColor: "#eff6ff",
      };
    }

    if (normalized === "processing") {
      return {
        title: "Refund Processing",
        message: "Your refund is being processed and will be credited within 5-7 working days.",
        icon: "time-outline" as any,
        color: "#3b82f6",
        bgColor: "#eff6ff",
      };
    }

    return {
      title: "Refund Initiated",
      message: "Your refund has been initiated and is being processed. It will take 5-7 working days.",
      icon: "time-outline" as any,
      color: "#f59e0b",
      bgColor: "#fffbeb",
    };
  }, [refundStatus, refundGatewayStatus, refundCreditStatus]);

  const timeline = useMemo(() => {
    const refundInitiatedOn = selectedItem?.refundRequestedAt || order?.refundRequestedAt || order?.updatedAt || order?.createdAt;
    
    return [
      {
        label: "Refund Initiated",
        date: refundInitiatedOn ? new Date(refundInitiatedOn).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true }) : "Processing",
        done: true,
      },
      {
        label: "Refund Processing",
        date: "Takes 3-5 working days",
        done: ["processing", "completed"].includes(refundStatus) || refundGatewayStatus === "processed" || refundCreditStatus === "pending_credit" || refundCreditStatus === "credited",
      },
      {
        label: "Refund Processed",
        date: "Gateway confirmed",
        done: refundGatewayStatus === "processed" || refundCreditStatus === "pending_credit" || refundCreditStatus === "credited" || refundStatus === "completed",
      },
      {
        label: "Amount Credited",
        date: "Within 5-7 working days",
        done: refundCreditStatus === "credited" || refundStatus === "completed",
      },
    ];
  }, [refundStatus, refundGatewayStatus, refundCreditStatus, selectedItem, order]);

  const processedOn = useMemo(() => {
    const date = selectedItem?.refundCreditedAt || order?.refundCreditedAt || order?.refundGatewayUpdatedAt || selectedItem?.refundTime || order?.refundTime;
    return date ? new Date(date).toLocaleDateString("en-IN") : "Pending";
  }, [selectedItem, order]);

  const refundId = selectedItem?.refundId || order?.refundId || `rfnd_${String(id).slice(-12)}`;
  const paymentId = order?.razorpayPaymentId || `pay_${String(id).slice(-12)}`;
  const rrn = order?.bankRRN || order?.razorpayRRN || "-";

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={{ marginTop: 16, color: "#64748b", fontWeight: "500", fontSize: 14 }}>Loading refund details...</Text>
      </View>
    );
  }

  if (error || !selectedItem) {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", paddingHorizontal: 40 }}>
        <Ionicons name="alert-circle-outline" size={64} color="#ef4444" />
        <Text style={{ fontSize: 20, fontWeight: "bold", color: "#0f172a", marginTop: 16, textAlign: "center" }}>{error || "Not found"}</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 32, backgroundColor: "#0f172a", paddingHorizontal: 40, paddingVertical: 12, borderRadius: 16 }}>
          <Text style={{ color: "#fff", fontWeight: "bold" }}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-100">
        <Pressable onPress={() => router.back()} className="p-1">
          <Ionicons name="arrow-back" size={24} color="#64748b" />
        </Pressable>
        <Text className="text-sm font-semibold text-slate-500 ml-2">Back</Text>
        <Text className="flex-1 text-xs text-slate-400 text-right font-medium">Refund Page: rfnd_{String(id).slice(-12)}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>
        {/* Main Status Card */}
        <View className="bg-white rounded-[24px] border border-slate-200 shadow-sm overflow-hidden mb-6">
          <View className="p-6" style={{ backgroundColor: statusInfo.bgColor }}>
            <View className="flex-row items-start gap-3">
              <View className="w-8 h-8 rounded-full bg-white items-center justify-center border border-slate-100">
                 <Ionicons name={statusInfo.icon as any} size={18} color={statusInfo.color} />
              </View>
              <View className="flex-1">
                <Text className="text-2xl font-black text-slate-900">{statusInfo.title}</Text>
                <Text className="text-xs text-slate-500 mt-1 leading-4">{statusInfo.message}</Text>
                <Text className="text-[10px] font-bold text-slate-400 mt-3 uppercase tracking-wider">Order #{selectedItem.orderNumber} | {selectedItem.productName}</Text>
              </View>
            </View>
          </View>

          {/* Details Grid */}
          <View className="p-4 border-t border-slate-100">
             <View className="flex-row mb-6">
                <View className="flex-1 px-2">
                   <View className="flex-row items-center gap-1.5 mb-1">
                      <Ionicons name="card-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase">Refund Amount</Text>
                   </View>
                   <View>
                      <Text className="text-base font-black text-slate-900">₹{refundAmount.toFixed(2)}</Text>
                      {Number(order?.walletAmount || 0) > 0 && Number(order?.razorpayAmount || 0) > 0 && (
                        <Text className="text-[9px] text-slate-400 font-bold">
                          (₹{Number(order.walletAmount).toFixed(2)} + ₹{Number(order.razorpayAmount).toFixed(2)})
                        </Text>
                      )}
                   </View>
                </View>
                <View className="flex-1 px-2">
                   <View className="flex-row items-center gap-1.5 mb-1">
                      <Ionicons name="wallet-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase">Refund Method</Text>
                   </View>
                   <View>
                      {Number(order?.walletAmount || 0) > 0 && Number(order?.razorpayAmount || 0) > 0 ? (
                        <View>
                          <Text className="text-[11px] font-bold text-slate-700">Wallet + UPI</Text>
                          <Text className="text-[9px] text-slate-500 font-medium leading-3">Split Refund</Text>
                        </View>
                      ) : (
                        <Text className="text-sm font-bold text-slate-700">
                          {String(order?.paymentMethod || "").toUpperCase() === "ONLINE" ? "UPI (Bank Account)" : "Wallet Credit"}
                        </Text>
                      )}
                   </View>
                </View>
             </View>

             <View className="flex-row">
                <View className="flex-1 px-2">
                   <View className="flex-row items-center gap-1.5 mb-1">
                      <Ionicons name="calendar-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase">Processed On</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-700">{processedOn}</Text>
                </View>
                <View className="flex-1 px-2">
                   <View className="flex-row items-center gap-1.5 mb-1">
                      <Ionicons name="time-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase">Expected Credit</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-700">Within 5-7 working days</Text>
                </View>
             </View>
          </View>

          {/* Secondary Details */}
          <View className="p-4 bg-slate-50/50 border-t border-slate-100">
              <View className="flex-row mb-4">
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Payment ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{paymentId}</Text>
                </View>
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Order ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{String(id).slice(0, 12)}</Text>
                </View>
             </View>
             <View className="flex-row">
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Reference ID (Refund)</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{refundId}</Text>
                </View>
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Bank RRN</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{rrn}</Text>
                </View>
             </View>
          </View>

          {/* Reference ID Green Box */}
          <View className="m-4 p-4 bg-emerald-50 rounded-xl border border-emerald-100 flex-row items-center gap-3">
             <Ionicons name="receipt-outline" size={20} color="#10b981" />
              <View>
                <Text className="text-[10px] font-bold text-emerald-900 uppercase">Reference ID</Text>
                <Text className="text-xs font-mono text-emerald-700 mt-0.5">{refundId}</Text>
              </View>
          </View>
        </View>

        {/* Timeline Card */}
        <View className="bg-white rounded-[24px] border border-slate-200 p-6 mb-6">
           <Text className="text-lg font-black text-slate-900 mb-6">Refund Status Timeline</Text>
           <View>
              {timeline.map((step, index) => (
                <View key={index} className="flex-row gap-4">
                   <View className="items-center">
                      <View className={`w-6 h-6 rounded-full items-center justify-center ${step.done ? "bg-emerald-500" : "bg-slate-200"}`}>
                         <Ionicons name={step.done ? "checkmark" : "ellipse"} size={14} color="#fff" />
                      </View>
                      {index < timeline.length - 1 && (
                        <View className={`w-[2px] h-10 ${step.done ? "bg-emerald-200" : "bg-slate-100"}`} />
                      )}
                   </View>
                   <View className="flex-1 pb-4">
                      <Text className={`text-sm font-bold ${step.done ? "text-slate-900" : "text-slate-400"}`}>{step.label}</Text>
                      <Text className="text-xs text-slate-500 mt-1">{step.date}</Text>
                   </View>
                </View>
              ))}
           </View>
        </View>

        {/* Action Buttons */}
        <View className="flex-row gap-3">
           <Pressable 
             onPress={() => router.push("/orders")}
             className="flex-1 bg-teal-800 py-4 rounded-xl items-center shadow-lg shadow-teal-900/20"
           >
              <Text className="text-white font-bold text-sm uppercase tracking-wider">Back to Orders</Text>
           </Pressable>
           <Pressable 
             onPress={() => router.push("/supports")}
             className="flex-1 bg-white border border-teal-800 py-4 rounded-xl items-center flex-row justify-center gap-2"
           >
              <Ionicons name="headset-outline" size={18} color="#115e59" />
              <Text className="text-teal-800 font-bold text-sm uppercase tracking-wider">Support</Text>
           </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
