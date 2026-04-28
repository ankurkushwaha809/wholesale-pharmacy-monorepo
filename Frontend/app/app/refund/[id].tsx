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
import { getMyOrders } from "@/src/api";
import { flattenOrderedProducts, type FlattenedOrderProduct } from "@/src/utils/order";

export default function RefundDetailScreen() {
  const { id, lineItem } = useLocalSearchParams<{ id: string; lineItem?: string }>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<FlattenedOrderProduct | null>(null);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await getMyOrders();
        const orders = Array.isArray(data) ? data : (data as any)?.orders || [];
        const flattened = flattenOrderedProducts(orders);
        
        let found = null;
        if (lineItem) {
          found = flattened.find(item => item.id === lineItem);
        }
        if (!found) {
          found = flattened.find(item => item.orderId === id);
        }

        if (found) {
          setSelectedItem(found);
        } else {
          setError("Refund details not found for this order.");
        }
      } catch (err) {
        setError("Failed to load refund details.");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id, lineItem]);

  if (loading) {
    return (
      <View className="flex-1 bg-white items-center justify-center">
        <ActivityIndicator size="large" color="#2563eb" />
        <Text className="mt-4 text-slate-500 font-medium text-sm">Loading refund details...</Text>
      </View>
    );
  }

  if (error || !selectedItem) {
    return (
      <View className="flex-1 bg-white items-center justify-center px-10">
        <Ionicons name="alert-circle-outline" size={64} color="#ef4444" />
        <Text className="text-xl font-bold text-slate-900 mt-4 text-center">{error || "Not found"}</Text>
        <Pressable onPress={() => router.back()} className="mt-8 bg-slate-900 px-10 py-3 rounded-2xl">
          <Text className="text-white font-bold">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const isRefunded = selectedItem.refundStatus === "completed" || selectedItem.status === "REFUNDED";
  const processedOn = selectedItem.refundRequestedAt ? new Date(selectedItem.refundRequestedAt).toLocaleDateString() : "-";
  
  // Timeline steps
  const timeline = [
    { label: "Refund Initiated", date: "27 Apr 2026, 01:07 am", done: true },
    { label: "Refund Processing", date: "Takes 3-5 working days", done: true },
    { label: "Refund Processed", date: "Gateway confirmed", done: true },
    { label: "Amount Credited", date: "Within 5-7 working days after processing", done: false },
  ];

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
          <View className="p-6 bg-blue-50/50">
            <View className="flex-row items-start gap-3">
              <View className="w-8 h-8 rounded-full bg-white items-center justify-center border border-blue-100">
                 <Ionicons name="sync" size={18} color="#2563eb" />
              </View>
              <View className="flex-1">
                <Text className="text-2xl font-black text-slate-900">Refund Processed</Text>
                <Text className="text-xs text-slate-500 mt-1 leading-4">The payment gateway has confirmed your refund. We are waiting for the bank to credit it to your account.</Text>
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
                   <Text className="text-base font-black text-slate-900">₹{selectedItem.lineTotal}</Text>
                </View>
                <View className="flex-1 px-2">
                   <View className="flex-row items-center gap-1.5 mb-1">
                      <Ionicons name="wallet-outline" size={14} color="#64748b" />
                      <Text className="text-[10px] text-slate-500 font-bold uppercase">Refund Method</Text>
                   </View>
                   <Text className="text-sm font-bold text-slate-700">{selectedItem.paymentMethod === "ONLINE" ? "UPI (Bank Account)" : "Wallet Credit"}</Text>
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
                   <Text className="text-[10px] font-mono text-slate-600">pay_{String(id).slice(-12)}</Text>
                </View>
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Order ID</Text>
                   <Text className="text-[10px] font-mono text-slate-600">{String(id).slice(0, 12)}</Text>
                </View>
             </View>
             <View className="flex-row">
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Reference ID (Refund)</Text>
                   <Text className="text-[10px] font-mono text-slate-600">rfnd_{String(id).slice(-12)}</Text>
                </View>
                <View className="flex-1 px-2">
                   <Text className="text-[9px] font-bold text-slate-400 uppercase mb-1">Bank RRN</Text>
                   <Text className="text-[10px] font-mono text-slate-600">-</Text>
                </View>
             </View>
          </View>

          {/* Reference ID Green Box */}
          <View className="m-4 p-4 bg-emerald-50 rounded-xl border border-emerald-100 flex-row items-center gap-3">
             <Ionicons name="receipt-outline" size={20} color="#10b981" />
             <View>
                <Text className="text-[10px] font-bold text-emerald-900 uppercase">Reference ID</Text>
                <Text className="text-xs font-mono text-emerald-700 mt-0.5">rfnd_{String(id).slice(-12)}</Text>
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
