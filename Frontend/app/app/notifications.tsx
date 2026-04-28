import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMyOrders, getMySupportTickets } from "@/src/api";
import { useAuth } from "@/src/context/AuthContext";
import { SkeletonList } from "@/src/components/Skeleton";
import { normalizeId } from "@/src/utils/product";

type AppNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  type: "order" | "support" | "welcome";
  read: boolean;
};

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const fetchAllData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [orderRes, supportRes] = await Promise.all([
        getMyOrders({ limit: 10 }),
        getMySupportTickets(),
      ]);

      const orders = Array.isArray(orderRes) ? orderRes : (orderRes as any)?.orders || [];
      const tickets = (supportRes as any)?.data || [];

      const list: AppNotification[] = [];

      // 1. Welcome Notification
      list.push({
        id: "welcome",
        title: `Welcome to Lucent, ${user?.name || "Customer"}!`,
        message: "Start exploring our wide range of medicines and healthcare products.",
        createdAt: user?.createdAt || new Date().toISOString(),
        type: "welcome",
        read: true,
      });

      // 2. Order Notifications
      orders.forEach((order: any) => {
        const id = normalizeId(order._id);
        list.push({
          id: `order-${id}`,
          title: "Order Update",
          message: `Your order #${id.slice(-8).toUpperCase()} is currently ${order.status || "placed"}.`,
          createdAt: order.updatedAt || order.createdAt,
          type: "order",
          read: false,
        });
      });

      // 3. Support Notifications
      tickets.forEach((ticket: any) => {
        const id = normalizeId(ticket._id);
        list.push({
          id: `support-${id}`,
          title: "Support Update",
          message: `Update on your support ticket: ${ticket.subject}`,
          createdAt: ticket.updatedAt || ticket.createdAt,
          type: "support",
          read: false,
        });
      });

      // Sort by date descending
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setNotifications(list);
    } catch (err) {
      console.error("Notifications fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const renderIcon = (type: AppNotification["type"]) => {
    switch (type) {
      case "order":
        return <View className="w-10 h-10 rounded-full bg-blue-100 items-center justify-center">
          <Ionicons name="cube-outline" size={20} color="#2563eb" />
        </View>;
      case "support":
        return <View className="w-10 h-10 rounded-full bg-amber-100 items-center justify-center">
          <Ionicons name="chatbubble-ellipses-outline" size={20} color="#d97706" />
        </View>;
      case "welcome":
        return <View className="w-10 h-10 rounded-full bg-emerald-100 items-center justify-center">
          <Ionicons name="sparkles-outline" size={20} color="#059669" />
        </View>;
    }
  };

  if (!isAuthenticated) {
    return (
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50 items-center justify-center px-4">
        <Ionicons name="notifications-off-outline" size={64} color="#94a3b8" />
        <Text className="text-slate-600 mt-4 text-center font-medium">Please login to see your notifications</Text>
        <Pressable
          onPress={() => router.push("/login")}
          className="mt-6 bg-blue-600 px-8 py-3 rounded-2xl shadow-lg shadow-blue-200"
        >
          <Text className="text-white font-bold">Login Now</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-100 shadow-sm">
        <Pressable onPress={() => router.back()} className="p-1 -ml-1">
          <Ionicons name="chevron-back" size={28} color="#1e293b" />
        </Pressable>
        <Text className="flex-1 text-xl font-bold text-slate-900 ml-2">Notifications</Text>
        <Pressable onPress={fetchAllData} className="p-1">
          <Ionicons name="refresh" size={22} color="#2563eb" />
        </Pressable>
      </View>

      {loading ? (
        <View className="p-4">
          <SkeletonList count={8} />
        </View>
      ) : notifications.length === 0 ? (
        <View className="flex-1 items-center justify-center px-10">
          <View className="w-24 h-24 rounded-full bg-slate-100 items-center justify-center mb-6">
            <Ionicons name="notifications-outline" size={48} color="#94a3b8" />
          </View>
          <h2 className="text-xl font-bold text-slate-900 text-center">All caught up!</h2>
          <Text className="text-slate-500 text-center mt-2">
            You don't have any notifications at the moment.
          </Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 20 }}
          renderItem={({ item }) => (
            <View className="bg-white rounded-2xl p-4 mb-3 border border-slate-100 shadow-sm flex-row gap-4 items-center">
              {renderIcon(item.type)}
              <View className="flex-1">
                <View className="flex-row justify-between items-start">
                  <Text className="text-[15px] font-bold text-slate-900">{item.title}</Text>
                  <Text className="text-[10px] text-slate-400">
                    {new Date(item.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                  </Text>
                </View>
                <Text className="text-[13px] text-slate-600 mt-1" numberOfLines={2}>{item.message}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}
