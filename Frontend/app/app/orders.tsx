import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  Image,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMyOrders, getOrderTracking } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { SkeletonList } from "@/src/components/Skeleton";
import { flattenOrderedProducts, type FlattenedOrderProduct } from "@/src/utils/order";

const STATUS_STEPS = [
  { key: "PLACED", label: "Placed", icon: "receipt-outline" as const },
  { key: "CONFIRMED", label: "Confirmed", icon: "checkmark-done-outline" as const },
  { key: "DISPATCHED", label: "Shipped", icon: "boat-outline" as const },
  { key: "DELIVERED", label: "Delivered", icon: "checkmark-circle" as const },
];

const STATUS_ORDER = ["PLACED", "CONFIRMED", "DISPATCHED", "DELIVERED", "CANCELLED"];

function getStepIndex(status: string): number {
  const raw = (status || "PLACED").toUpperCase();
  if (raw === "CANCELLED" || raw === "PENDING") return -1;
  const i = STATUS_ORDER.indexOf(raw);
  return i < 0 ? 0 : i;
}

function OrderStatusTimeline({ status }: { status: string }) {
  const currentIndex = getStepIndex(status);
  const statusUpper = (status || "PLACED").toUpperCase();
  const isCancelled = statusUpper === "CANCELLED";
  const isPending = statusUpper === "PENDING";

  if (isCancelled || isPending) return null;

  return (
    <View className="mt-4 flex-row items-center">
      {STATUS_STEPS.map((step, index) => {
        const stepOrderIndex = STATUS_ORDER.indexOf(step.key);
        const isDone = currentIndex > stepOrderIndex || (step.key === "DELIVERED" && statusUpper === "DELIVERED");
        const isCurrent = statusUpper === step.key;
        return (
          <View key={step.key} className="flex-1 flex-row items-center">
            <View className={`w-7 h-7 rounded-full items-center justify-center ${isDone ? "bg-blue-500" : isCurrent ? "bg-blue-600" : "bg-slate-200"}`}>
              <Ionicons name={isDone ? "checkmark" : step.icon} size={14} color={isDone || isCurrent ? "#fff" : "#94a3b8"} />
            </View>
            {index < STATUS_STEPS.length - 1 && (
              <View className={`h-0.5 flex-1 mx-1 rounded-full ${currentIndex > stepOrderIndex ? "bg-blue-500" : "bg-slate-200"}`} />
            )}
          </View>
        );
      })}
    </View>
  );
}

function formatIndianDate(dateStr: string) {
  if (!dateStr) return "";
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return dateStr;
  
  const day = String(dt.getDate()).padStart(2, '0');
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const year = dt.getFullYear();
  
  const time = dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).toUpperCase();

  return `${day}/${month}/${year} | ${time}`;
}

function TrackingTimeline({ activities }: { activities: any[] }) {
  if (!activities || activities.length === 0) {
    return (
      <View className="py-10 items-center">
        <View className="w-16 h-16 bg-slate-50 rounded-full items-center justify-center mb-4">
          <Ionicons name="cube-outline" size={32} color="#cbd5e1" />
        </View>
        <Text className="text-slate-500 text-center px-6">
          Live updates from Shiprocket will appear here once your package is in transit.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-8 pl-2">
      {activities.map((activity, index) => (
        <View key={index} className="flex-row gap-6">
          <View className="items-center">
            <View className={`w-4 h-4 rounded-full border-2 ${index === 0 ? "bg-blue-600 border-blue-100" : "bg-white border-slate-300"}`} />
            {index < activities.length - 1 && <View className="w-0.5 flex-1 bg-slate-100 my-2" />}
          </View>
          <View className="flex-1 -mt-1 pb-2">
            <View className="flex-row justify-between items-start mb-1">
               <Text className={`text-base font-black ${index === 0 ? "text-slate-900" : "text-slate-600"}`}>
                 {activity.status}
               </Text>
               <View className="bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                 <Text className="text-[9px] font-black text-slate-500 uppercase">{formatIndianDate(activity.date)}</Text>
               </View>
            </View>
            <Text className="text-xs text-slate-500 mb-3 leading-5 font-medium">{activity.activity}</Text>
            <View className="flex-row items-center justify-between">
                <View className={`flex-row items-center gap-1.5 px-2.5 py-1 rounded-full border ${(() => {
                  const status = (activity.status || "").toLowerCase();
                  return (status.includes("cancel") || status.includes("returned") || status.includes("rto")) ? "bg-rose-50 border-rose-100" : "bg-slate-50 border-slate-100";
                })()}`}>
                  <Ionicons name="location" size={10} color={(() => {
                    const status = (activity.status || "").toLowerCase();
                    return (status.includes("cancel") || status.includes("returned") || status.includes("rto")) ? "#e11d48" : "#64748b";
                  })()} />
                  {(() => {
                    const status = (activity.status || "").toLowerCase();
                    const isCancelled = status.includes("cancel") || status.includes("returned") || status.includes("rto");
                    return (
                      <Text className={`text-[10px] font-black uppercase tracking-wider ${isCancelled ? "text-rose-600" : "text-slate-500"}`}>
                        {isCancelled ? "CANCELLED" : (activity.location && activity.location !== "NA" ? activity.location : "ON THE WAY")}
                      </Text>
                    );
                  })()}
                </View>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const [orderedProducts, setOrderedProducts] = useState<FlattenedOrderProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);
  const [trackingData, setTrackingData] = useState<any>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  const fetchOrders = useCallback(() => {
    if (!isAuthenticated) return;
    setLoading(true);
    getMyOrders({ limit: 100 })
      .then((data) => {
        const rawOrders = Array.isArray(data) ? data : (data as any)?.orders || [];
        setOrderedProducts(flattenOrderedProducts(rawOrders));
      })
      .catch(() => setOrderedProducts([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  }, [fetchOrders]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const openTracking = (orderId: string) => {
    setTrackingOrderId(orderId);
    setTrackingLoading(true);
    getOrderTracking(orderId)
      .then(setTrackingData)
      .catch(() => setTrackingData({}))
      .finally(() => setTrackingLoading(false));
  };

  const handleRefundClick = (item: FlattenedOrderProduct) => {
    const oId = String(item.orderId || "");
    const lId = String(item.id || "");
    
    if (!oId || oId.includes("[object") || !oId.trim()) {
      alert("Refund details are being synchronized. Please try again in a few moments.");
      return;
    }

    // Ensure we are using the correct domain and path as per the website
    router.push({
      pathname: "/refund/[id]",
      params: { id: oId, lineItem: lId }
    });
  };

  const handleInvoiceDownload = (item: FlattenedOrderProduct) => {
    router.push(`/invoice/${item.id}`);
  };

  if (!isAuthenticated) {
    return (
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50 items-center justify-center px-4">
        <Text className="text-slate-500 mb-4 font-medium">Please login to view orders</Text>
        <Pressable onPress={() => router.replace("/login")} className="bg-blue-600 px-8 py-3 rounded-2xl shadow-lg shadow-blue-100">
          <Text className="text-white font-bold">Login</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-100 shadow-sm">
        <Pressable onPress={() => router.back()} className="p-1">
          <Ionicons name="chevron-back" size={28} color="#1e293b" />
        </Pressable>
        <Text className="flex-1 text-xl font-bold text-slate-900 ml-2">My Orders ({orderedProducts.length})</Text>
        <Pressable onPress={fetchOrders} disabled={loading} className="p-1">
          <Ionicons name="refresh" size={24} color={loading ? "#cbd5e1" : "#2563eb"} />
        </Pressable>
      </View>

      {loading ? (
        <View className="p-4"><SkeletonList count={6} hasImage /></View>
      ) : (
        <FlatList
          data={orderedProducts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[{ padding: 16, paddingBottom: insets.bottom + 20 }, orderedProducts.length === 0 && { flex: 1, justifyContent: 'center' }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-10">
              <View className="w-24 h-24 rounded-full bg-slate-100 items-center justify-center mb-6">
                <Ionicons name="receipt-outline" size={48} color="#94a3b8" />
              </View>
              <Text className="text-xl font-bold text-slate-900 text-center">No ordered products yet</Text>
              <Text className="text-slate-500 text-center mt-2">Orders will appear here once placed.</Text>
              <Pressable onPress={() => router.replace("/(tabs)")} className="mt-8 bg-blue-600 px-10 py-3 rounded-2xl shadow-lg shadow-blue-100">
                <Text className="text-white font-bold text-lg">Shop Now</Text>
              </Pressable>
            </View>
          }
          renderItem={({ item }) => {
            const isCancelled = item.status === "CANCELLED";
            const isRefunded = item.status === "REFUNDED";
            const isPending = item.status === "PENDING";
            const isDisabled = isCancelled || isRefunded || isPending;
            const isExpanded = expandedInvoiceId === item.id;
            
            return (
              <View className="bg-white rounded-[28px] p-5 mb-4 border border-slate-100 shadow-sm overflow-hidden">
                <View className="flex-row justify-between items-center mb-3">
                  <View>
                    <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider">#{item.orderNumber}</Text>
                    <Text className="text-[10px] text-slate-400 mt-0.5">{item.orderDate ? new Date(item.orderDate).toLocaleDateString() : ""}</Text>
                  </View>
                  <View className={`px-3 py-1 rounded-full border ${item.isDelivered ? "bg-emerald-50 border-emerald-100" : "bg-blue-50 border-blue-100"}`}>
                    <Text className={`text-[10px] font-bold ${item.isDelivered ? "text-emerald-700" : "text-blue-700"}`}>{item.deliveryLabel}</Text>
                  </View>
                </View>

                <View className="flex-row gap-4 mb-4">
                  <View className="w-20 h-20 bg-slate-50 rounded-2xl overflow-hidden border border-slate-100">
                    {item.productImage ? (
                      <Image source={{ uri: item.productImage }} className="w-full h-full" resizeMode="cover" />
                    ) : (
                      <View className="w-full h-full items-center justify-center">
                        <Ionicons name="image-outline" size={24} color="#cbd5e1" />
                      </View>
                    )}
                  </View>
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-slate-900 leading-tight" numberOfLines={2}>{item.productName}</Text>
                     <View className="flex-row items-center gap-2 mt-2">
                       <Text className="text-sm font-bold text-slate-900">₹{item.lineTotal}</Text>
                       <Text className="text-xs text-slate-400">Qty: {item.quantity}</Text>
                       <View className="w-1 h-1 rounded-full bg-slate-200" />
                       <Text className={`text-xs font-bold ${item.status === "PENDING" ? "text-amber-600" : "text-blue-600"}`}>{item.statusLabel}</Text>
                    </View>
                  </View>
                </View>

                <OrderStatusTimeline status={item.status} />

                {/* Invoice Section */}
                <View className="mt-5 border-t border-slate-50 pt-4">
                  <Pressable 
                    onPress={() => setExpandedInvoiceId(isExpanded ? null : item.id)}
                    className="flex-row justify-between items-center"
                  >
                    <View className="flex-row items-center gap-2">
                      <Ionicons name="document-text-outline" size={18} color="#64748b" />
                      <Text className="text-sm font-bold text-slate-700">Invoice Details</Text>
                    </View>
                    <Ionicons name={isExpanded ? "chevron-up" : "chevron-down"} size={18} color="#64748b" />
                  </Pressable>

                  {isExpanded && (
                    <View className="mt-4 bg-slate-50 rounded-2xl p-4 border border-slate-100">
                      <View className="flex-row justify-between mb-2">
                        <Text className="text-xs text-slate-500">Unit Price</Text>
                        <Text className="text-xs font-bold text-slate-700">₹{item.unitPrice}</Text>
                      </View>
                      <View className="flex-row justify-between mb-2">
                        <Text className="text-xs text-slate-500">Quantity</Text>
                        <Text className="text-xs font-bold text-slate-700">x{item.quantity}</Text>
                      </View>
                      <View className="h-[1px] bg-slate-200 my-2" />
                      <View className="flex-row justify-between mb-3">
                        <Text className="text-sm font-bold text-slate-700">Total Amount</Text>
                        <Text className="text-sm font-black text-blue-600">₹{item.lineTotal}</Text>
                      </View>

                      {(item.walletAmount ?? 0) > 0 && (
                        <View className="flex-row justify-between mb-2">
                          <Text className="text-[10px] text-slate-500 font-bold uppercase">Paid via Wallet</Text>
                          <Text className="text-[10px] font-bold text-emerald-600">-₹{(item.walletAmount ?? 0).toFixed(2)}</Text>
                        </View>
                      )}
                      {(item.razorpayAmount ?? 0) > 0 && (
                        <View className="flex-row justify-between mb-2">
                          <Text className="text-[10px] text-slate-500 font-bold uppercase">Paid Online</Text>
                          <Text className="text-[10px] font-bold text-blue-600">₹{(item.razorpayAmount ?? 0).toFixed(2)}</Text>
                        </View>
                      )}
                      
                      {isDisabled ? (
                        <View className="mt-2 bg-amber-50/50 p-3 rounded-xl border border-amber-100">
                          <View className="flex-row items-center gap-3 mb-2 opacity-40">
                             <Text className="text-xs font-bold text-slate-600">Invoice Downloads:</Text>
                             <View className="flex-row gap-2">
                                <View className="bg-slate-200 px-2 py-1 rounded-md flex-row items-center gap-1">
                                   <Ionicons name="document-outline" size={10} color="#94a3b8" />
                                   <Text className="text-[10px] font-bold text-slate-400">PDF</Text>
                                </View>
                                <View className="bg-slate-200 px-2 py-1 rounded-md flex-row items-center gap-1">
                                   <Ionicons name="image-outline" size={10} color="#94a3b8" />
                                   <Text className="text-[10px] font-bold text-slate-400">JPEG</Text>
                                </View>
                             </View>
                          </View>
                          <Text className="text-[11px] text-amber-800 font-medium italic">
                            {isPending 
                              ? "Order is pending payment. Complete payment to download invoice." 
                              : `This order has been ${isCancelled ? "cancelled" : "refunded"}, so invoice download is not available.`}
                          </Text>
                        </View>
                      ) : (
                        <Pressable 
                          onPress={() => handleInvoiceDownload(item)}
                          className="mt-2 bg-white border border-blue-200 py-3 rounded-xl items-center flex-row justify-center gap-2"
                        >
                          <Ionicons name="cloud-download-outline" size={18} color="#2563eb" />
                          <Text className="text-blue-700 font-bold text-xs uppercase tracking-wider">Download PDF Invoice</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>

                <View className="flex-row gap-2 mt-4">
                  <Pressable 
                    onPress={() => router.push(`/product/${item.productId}`)}
                    className="flex-1 bg-slate-900 py-3 rounded-2xl items-center"
                  >
                    <Text className="text-white font-bold text-sm">View Product</Text>
                  </Pressable>
                  
                  {isCancelled ? (
                    <Pressable 
                      onPress={() => handleRefundClick(item)}
                      className="flex-1 bg-blue-600 py-3 rounded-2xl items-center flex-row justify-center gap-2"
                    >
                      <Text className="text-white font-bold text-sm">View Refund</Text>
                      <Ionicons name="open-outline" size={16} color="#fff" />
                    </Pressable>
                  ) : item.isDelivered ? (
                    <Pressable 
                      onPress={() => Linking.openURL("https://kuremedi.com/support?topic=return")}
                      className="flex-1 bg-white border border-slate-200 py-3 rounded-2xl items-center"
                    >
                      <Text className="text-slate-700 font-bold text-sm">Return</Text>
                    </Pressable>
                  ) : item.shiprocketAwb ? (
                    <Pressable 
                      onPress={() => openTracking(item.orderId)}
                      className="flex-1 bg-blue-50 border border-blue-200 py-3 rounded-2xl items-center"
                    >
                      <Text className="text-blue-700 font-bold text-sm">Track</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal visible={!!trackingOrderId} transparent animationType="slide" statusBarTranslucent>
        <View className="flex-1 bg-black/60">
          <Pressable onPress={() => setTrackingOrderId(null)} className="flex-1" />
          <View 
            onStartShouldSetResponder={() => true} 
            className="bg-white rounded-t-[40px] shadow-2xl w-full"
            style={{ 
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              minHeight: 550,
              maxHeight: '90%',
              paddingBottom: insets.bottom + 40,
              backgroundColor: 'white'
            }}
          >
            <View className="w-12 h-1.5 bg-slate-200 rounded-full self-center mt-4 mb-6" />
            <View className="flex-row justify-between items-center px-6 mb-6">
              <Text className="text-2xl font-black text-slate-900">Track Order</Text>
              <Pressable onPress={() => setTrackingOrderId(null)} className="w-8 h-8 rounded-full bg-slate-100 items-center justify-center">
                <Ionicons name="close" size={20} color="#64748b" />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} className="px-6" contentContainerStyle={{ paddingBottom: 60 }}>
              <View className="pb-4">
                {trackingData?.order && (
                  <View className="bg-slate-50 rounded-3xl p-5 mb-8 border border-slate-100 shadow-sm">
                    <View className="flex-row justify-between mb-4">
                      <View>
                        <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">AWB Number</Text>
                        <Text className="text-sm font-black text-slate-900">{trackingData.order.trackingNumber || "Pending"}</Text>
                      </View>
                      <View className="items-end">
                        <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Courier</Text>
                        <Text className="text-sm font-black text-slate-900">{trackingData.order.shiprocketCourierName || "Shiprocket"}</Text>
                      </View>
                    </View>
                    <View className="h-[1px] bg-slate-200 mb-4" />
                    <View className="flex-row items-center gap-3">
                      <View className="w-10 h-10 rounded-2xl bg-blue-50 items-center justify-center">
                        <Ionicons name="time" size={20} color="#2563eb" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Expected Delivery</Text>
                        <Text className="text-sm font-black text-slate-900">
                          {trackingData.order.edd 
                            ? new Date(trackingData.order.edd).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                            : trackingData.order.shiprocketEstimatedDeliveryDays 
                              ? `${trackingData.order.shiprocketEstimatedDeliveryDays} Days` 
                              : "Calculating..."}
                        </Text>
                      </View>
                      {trackingData.order.trackingUrl && (
                        <Pressable 
                          onPress={() => Linking.openURL(trackingData.order.trackingUrl)}
                          className="bg-blue-600 px-4 py-2 rounded-xl shadow-sm"
                        >
                          <Text className="text-white text-[10px] font-bold uppercase">View Live</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}
                <TrackingTimeline activities={trackingData?.tracking?.tracking_data?.shipment_track_activities || []} />
                
                <View className="mt-12 pt-6 border-t border-slate-100">
                  <Text className="text-[10px] text-slate-400 font-medium text-center italic leading-4">
                    Live data synchronized via Shiprocket API.{"\n"}
                    Timestamps are in Indian Standard Time (IST).
                  </Text>
                </View>
              </View>
            </ScrollView>
            {/* Safe Area Extra Block */}
            <View style={{ height: 100, backgroundColor: 'white', position: 'absolute', bottom: -100, left: 0, right: 0 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
