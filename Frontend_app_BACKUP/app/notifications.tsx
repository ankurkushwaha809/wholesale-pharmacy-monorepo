import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  Text,
  View,
  ScrollView,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { 
    getMyOrders, 
    getMySupportTickets, 
    getCart, 
    getMarketingBanners,
    getNotificationState,
    markNotificationsRead,
    deleteNotification as deleteNotificationApi
} from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { SkeletonList } from "@/src/components/Skeleton";
import { normalizeId } from "@/src/utils/product";

type AppNotification = {
  id: string;
  title: string;
  message: string;
  detail?: string;
  createdAt: string;
  type: string;
  read: boolean;
};

const NOTIFICATION_FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "order", label: "Orders" },
  { key: "payment", label: "Payments" },
  { key: "shipping", label: "Shipping" },
  { key: "refund", label: "Refunds" },
  { key: "review", label: "Reviews" },
  { key: "cart", label: "Cart" },
  { key: "wishlist", label: "Wishlist" },
  { key: "offer", label: "Offers" },
  { key: "support", label: "Support" },
  { key: "kyc", label: "KYC" },
];

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [lastSeenAt, setLastSeenAt] = useState(0);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const fetchAllData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [orderRes, supportRes, cartRes, bannerRes, stateRes] = await Promise.all([
        getMyOrders(),
        getMySupportTickets(),
        getCart(),
        getMarketingBanners(),
        getNotificationState().catch(() => ({ lastSeenAt: 0, dismissedIds: [] }))
      ]);

      const state = stateRes?.data || stateRes || { lastSeenAt: 0, dismissedIds: [] };
      const currentLastSeen = Number(state.lastSeenAt || 0);
      const currentDismissed = Array.isArray(state.dismissedIds) ? state.dismissedIds : [];
      
      setLastSeenAt(currentLastSeen);
      setDismissedIds(currentDismissed);

      const orders = Array.isArray(orderRes) ? orderRes : (orderRes as any)?.orders || [];
      const tickets = (supportRes as any)?.data || [];
      const cartItems = (cartRes as any)?.items || [];
      const banners = (bannerRes as any)?.data || [];

      const list: AppNotification[] = [];

      // 1. Welcome Notification
      list.push({
        id: "welcome",
        title: `Welcome, ${user?.name || "Customer"}!`,
        message: "Start exploring our wide range of medicines and healthcare products.",
        detail: "Lucent Health & Wellness",
        createdAt: user?.createdAt || new Date().toISOString(),
        type: "welcome",
        read: true,
      });

      // 2. Order related notifications
      orders.forEach((order: any) => {
        const id = normalizeId(order._id);
        const shortId = id.slice(-8).toUpperCase();
        const status = (order.status || "placed").toUpperCase();
        const updatedAt = order.updatedAt || order.createdAt;
        const productName = order.items?.[0]?.name || order.items?.[0]?.productName || "Product";
        const total = order.totalAmt || order.totalAmount || 0;

        // Base Order Notification
        list.push({
          id: `order-${id}`,
          title: `${productName} - Order #${shortId}`,
          message: status === "CANCELLED" ? "Order cancelled" : `Order is currently ${status.toLowerCase()}.`,
          detail: `${order.items?.length || 1} item - Rs.${total}`,
          createdAt: updatedAt,
          type: "order",
          read: ["DELIVERED", "CANCELLED"].includes(status),
        });

        // Shipping Notification
        if (order.shiprocketStatus || order.trackingUrl || order.shiprocketAwb) {
          list.push({
            id: `shipping-${id}`,
            title: `${productName} - Shipping update #${shortId}`,
            message: order.shiprocketStatus || "Preparing shipment",
            detail: order.shiprocketAwb ? `AWB ${order.shiprocketAwb}` : "Tracking details updated",
            createdAt: updatedAt,
            type: "shipping",
            read: status === "DELIVERED",
          });
        }

        // Payment Notification
        if (order.paymentStatus === "paid") {
          list.push({
            id: `payment-${id}`,
            title: `${productName} - Payment for order #${shortId}`,
            message: "Payment confirmed",
            detail: order.paymentMethod === "ONLINE" ? "Online payment update" : "Payment update",
            createdAt: updatedAt,
            type: "payment",
            read: true,
          });
        }

        // Refund Notification
        if (order.paymentStatus === "refunded" || order.refundStatus === "completed" || order.refundStatus === "processing") {
          list.push({
            id: `refund-${id}`,
            title: `${productName} - Refund update #${shortId}`,
            message: order.refundStatus === "completed" ? "Refund completed" : "Refund is processing",
            detail: order.refundStatus === "processing" ? "Refund initiated for this payment" : "Payment refunded",
            createdAt: order.refundAt || updatedAt,
            type: "refund",
            read: true,
          });
        }

        // Review Notification
        if (status === "DELIVERED") {
          list.push({
            id: `review-${id}`,
            title: "Share your feedback",
            message: `How was your experience with order #${shortId}? Rate us now!`,
            detail: "Rate your purchase",
            createdAt: updatedAt,
            type: "review",
            read: false,
          });
        }
      });

      // 3. Support Notifications
      tickets.forEach((ticket: any) => {
        const id = normalizeId(ticket._id);
        list.push({
          id: `support-${id}`,
          title: `Support Ticket #${ticket.ticketNo || "Update"}`,
          message: ticket.subject,
          detail: "Customer support update",
          createdAt: ticket.lastMessageAt || ticket.updatedAt || ticket.createdAt,
          type: "support",
          read: ticket.status === "CLOSED",
        });
      });

      // 4. Cart Notification
      if (cartItems.length > 0) {
        list.push({
          id: "cart-reminder",
          title: "Items in Cart",
          message: `You have ${cartItems.length} item(s) waiting for checkout.`,
          detail: "Ready for checkout",
          createdAt: new Date().toISOString(),
          type: "cart",
          read: false,
        });
      }

      // 5. Offers (from banners)
      banners.slice(0, 5).forEach((banner: any, index: number) => {
        list.push({
          id: `offer-${index}`,
          title: banner.title || "Special Offer",
          message: banner.subtitle || "Explore the latest deals!",
          detail: banner.ctaText || "Shop now",
          createdAt: banner.createdAt || new Date().toISOString(),
          type: "offer",
          read: true,
        });
      });

      // 6. KYC Notification
      if (user?.kyc !== "APPROVED") {
        list.push({
          id: "kyc-status",
          title: "KYC Account update",
          message: user?.kyc === "PENDING" ? "Your KYC is under review." : "Please complete your KYC to unlock all features.",
          detail: "KYC verification update",
          createdAt: user?.updatedAt || new Date().toISOString(),
          type: "kyc",
          read: false,
        });
      }

      // Filter out dismissed ones
      const visible = list.filter(n => !currentDismissed.includes(n.id));

      // Mark based on lastSeenAt
      const withReadStatus = visible.map(n => ({
          ...n,
          read: n.read || new Date(n.createdAt).getTime() <= currentLastSeen
      }));

      // Sort by date descending
      withReadStatus.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setNotifications(withReadStatus);
    } catch (err) {
      console.error("Notifications fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchAllData();
    setRefreshing(false);
  }, [fetchAllData]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const markAllRead = async () => {
    const now = Date.now();
    setLastSeenAt(now);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    try {
        await markNotificationsRead(now);
    } catch (err) {
        console.error("Mark all read error:", err);
    }
  };

  const deleteOne = async (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    setDismissedIds(prev => [...prev, id]);
    try {
        await deleteNotificationApi(id);
    } catch (err) {
        console.error("Delete notification error:", err);
    }
  };

  const filteredNotifications = useMemo(() => {
    let result = notifications;
    if (filter === "unread") return result.filter(n => !n.read);
    if (filter !== "all") return result.filter(n => n.type === filter);
    return result;
  }, [notifications, filter]);

  const unreadCount = useMemo(() => filteredNotifications.filter(n => !n.read).length, [filteredNotifications]);
  const totalCount = filteredNotifications.length;

  const renderIcon = (type: string) => {
    const iconSize = 16;
    switch (type) {
      case "order": return <Ionicons name="cube-outline" size={iconSize} color="#64748b" />;
      case "payment": return <Ionicons name="card-outline" size={iconSize} color="#64748b" />;
      case "shipping": return <Ionicons name="bus-outline" size={iconSize} color="#64748b" />;
      case "refund": return <Ionicons name="refresh-outline" size={iconSize} color="#64748b" />;
      case "support": return <Ionicons name="chatbubble-outline" size={iconSize} color="#64748b" />;
      case "cart": return <Ionicons name="cart-outline" size={iconSize} color="#64748b" />;
      case "offer": return <Ionicons name="gift-outline" size={iconSize} color="#64748b" />;
      case "kyc": return <Ionicons name="shield-checkmark-outline" size={iconSize} color="#64748b" />;
      case "review": return <Ionicons name="star-outline" size={iconSize} color="#64748b" />;
      default: return <Ionicons name="notifications-outline" size={iconSize} color="#64748b" />;
    }
  };

  const getBadgeStyle = (type: string) => {
    switch (type) {
        case "refund": return { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700", label: "REFUND" };
        case "payment": return { bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", label: "PAYMENT" };
        case "shipping": return { bg: "bg-indigo-50", border: "border-indigo-200", text: "text-indigo-700", label: "SHIPPING" };
        case "order": return { bg: "bg-rose-50", border: "border-rose-200", text: "text-rose-700", label: "ORDER" };
        default: return { bg: "bg-slate-50", border: "border-slate-200", text: "text-slate-700", label: type.toUpperCase() };
    }
  }

  if (!isAuthenticated) {
    return (
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50 items-center justify-center px-4">
        <Ionicons name="notifications-off-outline" size={64} color="#94a3b8" />
        <Text className="text-slate-600 mt-4 text-center font-medium">Please login to see your notifications</Text>
        <Pressable onPress={() => router.push("/login")} className="mt-6 bg-blue-600 px-8 py-3 rounded-2xl shadow-lg shadow-blue-200">
          <Text className="text-white font-bold">Login Now</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      {/* Header */}
      <View className="bg-white border-b border-slate-100 px-5 pb-5">
        <View className="flex-row items-center justify-between py-2">
          <Pressable onPress={() => router.back()} className="w-10 h-10 items-center justify-center -ml-3">
            <Ionicons name="chevron-back" size={28} color="#1e293b" />
          </Pressable>
          <View className="flex-row items-center gap-2">
            <View className="bg-slate-100 px-3 py-1.5 rounded-full">
                <Text className="text-[10px] font-bold text-slate-600">Total : {totalCount}</Text>
            </View>
            <View className={`px-3 py-1.5 rounded-full flex-row items-center gap-1 ${unreadCount > 0 ? "bg-blue-50" : "bg-slate-100"}`}>
                <Ionicons name="notifications" size={12} color={unreadCount > 0 ? "#2563eb" : "#64748b"} />
                <Text className={`text-[10px] font-bold ${unreadCount > 0 ? "text-blue-600" : "text-slate-600"}`}>{unreadCount} unread</Text>
            </View>
          </View>
        </View>

        <View className="mt-2 flex-row items-end justify-between">
            <View className="flex-1">
                <Text className="text-2xl font-black text-slate-900">Notifications</Text>
                <Text className="text-[11px] text-slate-500 mt-0.5" numberOfLines={1}>Orders, payments, shipping, offers, and support</Text>
            </View>
            <Pressable onPress={markAllRead} className="bg-slate-100 px-4 py-2 rounded-xl">
                <Text className="text-[10px] font-black text-slate-600 uppercase">Mark all read</Text>
            </Pressable>
        </View>

        {/* Filters ScrollView */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-4" contentContainerStyle={{ gap: 8 }}>
          {NOTIFICATION_FILTERS.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              className={`px-4 py-2 rounded-full ${filter === item.key ? "bg-blue-600 shadow-md shadow-blue-200" : "bg-slate-100"}`}
            >
              <Text className={`text-[11px] font-bold ${filter === item.key ? "text-white" : "text-slate-600"}`}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View className="p-4"><SkeletonList count={8} /></View>
      ) : (
        <FlatList
          data={filteredNotifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[{ padding: 16, paddingBottom: insets.bottom + 20 }, filteredNotifications.length === 0 && { flex: 1, justifyContent: 'center' }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-10">
              <View className="w-24 h-24 rounded-full bg-slate-100 items-center justify-center mb-6">
                <Ionicons name="notifications-outline" size={48} color="#94a3b8" />
              </View>
              <Text className="text-xl font-bold text-slate-900 text-center">No notifications found</Text>
              <Text className="text-slate-500 text-center mt-2 font-medium leading-5">There are no updates in this category at the moment.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const badge = getBadgeStyle(item.type);
            
            const handlePress = async () => {
                const timestamp = new Date(item.createdAt).getTime();
                // Mark as read locally and sync
                setNotifications(prev => prev.map(n => n.id === item.id ? { ...n, read: true } : n));
                try {
                    await markNotificationsRead(timestamp);
                } catch (e) {}

                switch (item.type) {
                    case "order":
                    case "shipping":
                    case "payment":
                    case "refund":
                    case "review":
                        router.push("/orders");
                        break;
                    case "support":
                        router.push("/supports");
                        break;
                    case "cart":
                        router.push("/(tabs)/cart");
                        break;
                    case "kyc":
                        router.push("/kyc");
                        break;
                    case "offer":
                    case "welcome":
                        router.push("/(tabs)");
                        break;
                    default:
                        break;
                }
            };

            return (
                <Pressable onPress={handlePress}>
                    <View className={`bg-white rounded-2xl p-4 mb-4 border border-slate-100 shadow-[0_4px_16px_rgba(0,0,0,0.03)] ${!item.read ? "border-l-4 border-l-blue-600" : ""}`}>
                        <View className="flex-row items-start gap-3">
                            {/* Icon Box */}
                            <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center border border-slate-100 mt-1">
                                {renderIcon(item.type)}
                            </View>

                            <View className="flex-1">
                                {/* Card Header */}
                                <View className="flex-row justify-between items-start">
                                    <Text className="flex-1 text-[13px] font-bold text-slate-900 mr-2 leading-5" numberOfLines={2}>
                                        {item.title}
                                    </Text>
                                    <View className={`px-2 py-0.5 rounded-full border ${badge.bg} ${badge.border}`}>
                                        <Text className={`text-[9px] font-black ${badge.text}`}>{badge.label}</Text>
                                    </View>
                                </View>

                                {/* Message */}
                                <Text className="text-[12px] text-slate-700 mt-1 font-medium leading-5" numberOfLines={2}>{item.message}</Text>
                                
                                {/* Detail Line */}
                                {item.detail && (
                                    <Text className="text-[10px] text-slate-400 mt-0.5 font-bold">{item.detail}</Text>
                                )}

                                {/* Bottom Footer */}
                                <View className="flex-row justify-between items-center mt-2 pt-2 border-t border-slate-50">
                                    <Text className="text-[10px] text-slate-400 font-medium">
                                        {new Date(item.createdAt).toLocaleDateString("en-IN", { day: '2-digit', month: 'short' })} • {new Date(item.createdAt).toLocaleTimeString("en-IN", { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </Text>
                                    
                                    <View className="flex-row items-center gap-3">
                                        <Pressable onPress={() => deleteOne(item.id)}>
                                            <Ionicons name="trash-outline" size={16} color="#f43f5e" />
                                        </Pressable>
                                    </View>
                                </View>
                            </View>
                        </View>
                    </View>
                </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}
