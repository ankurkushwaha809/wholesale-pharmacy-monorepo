import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMyOrders } from "@/src/api";
import { flattenOrderedProducts, type FlattenedOrderProduct } from "@/src/utils/order";

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState<FlattenedOrderProduct | null>(null);

  useEffect(() => {
    getMyOrders().then(data => {
      const orders = Array.isArray(data) ? data : (data as any)?.orders || [];
      const flattened = flattenOrderedProducts(orders);
      const found = flattened.find(o => o.id === id || o.orderId === id);
      setItem(found || null);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  if (loading) return <View className="flex-1 items-center justify-center bg-white"><ActivityIndicator color="#2563eb" /></View>;
  if (!item) return <View className="flex-1 items-center justify-center bg-white"><Text>Invoice not found</Text></View>;

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-100">
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-200">
        <Pressable onPress={() => router.back()} className="p-1">
          <Ionicons name="close" size={28} color="#1e293b" />
        </Pressable>
        <Text className="flex-1 text-lg font-bold text-slate-900 ml-2">Tax Invoice</Text>
        <Pressable className="bg-blue-600 px-4 py-1.5 rounded-full">
           <Text className="text-white font-bold text-xs">SHARE</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <View className="bg-white rounded-3xl p-6 shadow-sm">
           {/* Seller Header */}
           <View className="mb-6 border-b border-slate-100 pb-4">
              <Text className="text-blue-600 font-black text-xl mb-1">LUCENT BIOTECH LTD</Text>
              <Text className="text-[10px] text-slate-500 uppercase tracking-tighter">16/5, NALHERA AJANTPUR, PURANA IQBALPUR ROAD, ROORKEE-247667</Text>
              <Text className="text-[10px] text-slate-500 mt-1 font-bold">GSTIN: 05AABCL0886F2ZN</Text>
           </View>

           {/* Invoice Info Row */}
           <View className="flex-row justify-between mb-8">
              <View>
                 <Text className="text-[10px] font-bold text-slate-400 uppercase">Invoice No.</Text>
                 <Text className="text-sm font-black text-slate-900">L25-{item.orderNumber}</Text>
              </View>
              <View className="items-end">
                 <Text className="text-[10px] font-bold text-slate-400 uppercase">Date</Text>
                 <Text className="text-sm font-black text-slate-900">{item.orderDate ? new Date(item.orderDate).toLocaleDateString() : "-"}</Text>
              </View>
           </View>

           {/* Items Table */}
           <View className="mb-8">
              <View className="flex-row bg-slate-50 p-2 rounded-lg mb-2">
                 <Text className="flex-1 text-[10px] font-bold text-slate-500">DESCRIPTION</Text>
                 <Text className="w-12 text-[10px] font-bold text-slate-500 text-center">QTY</Text>
                 <Text className="w-16 text-[10px] font-bold text-slate-500 text-right">AMOUNT</Text>
              </View>
              <View className="flex-row p-2">
                 <Text className="flex-1 text-xs font-bold text-slate-800">{item.productName}</Text>
                 <Text className="w-12 text-xs font-bold text-slate-800 text-center">{item.quantity}</Text>
                 <Text className="w-16 text-xs font-bold text-slate-800 text-right">₹{item.lineTotal}</Text>
              </View>
           </View>

           {/* Totals */}
           <View className="bg-slate-50 rounded-2xl p-4">
              <View className="flex-row justify-between mb-2">
                 <Text className="text-slate-500 text-xs">Sub Total</Text>
                 <Text className="text-slate-800 font-bold text-xs">₹{item.lineTotal}</Text>
              </View>
              <View className="flex-row justify-between mb-2">
                 <Text className="text-slate-500 text-xs">Tax (GST)</Text>
                 <Text className="text-slate-800 font-bold text-xs">Included</Text>
              </View>
              <View className="h-[1px] bg-slate-200 my-2" />
              <View className="flex-row justify-between">
                 <Text className="text-slate-900 font-black text-base">Grand Total</Text>
                 <Text className="text-blue-600 font-black text-base">₹{item.lineTotal}</Text>
              </View>
           </View>

           {/* Footer Note */}
           <View className="mt-8 items-center">
              <Ionicons name="checkmark-circle" size={24} color="#10b981" />
              <Text className="text-[10px] text-slate-400 mt-2 text-center uppercase tracking-widest font-bold">This is a computer generated invoice</Text>
           </View>
        </View>

        <Pressable 
          onPress={() => router.back()}
          className="mt-6 bg-slate-900 py-4 rounded-2xl items-center"
        >
           <Text className="text-white font-bold">CLOSE</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
