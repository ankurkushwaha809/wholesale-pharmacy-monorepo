import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState, useCallback, memo, useMemo } from "react";
import { Alert, FlatList, Pressable, RefreshControl, Text, TextInput, View, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../src/context/AuthContext";
import { useCart } from "../../src/context/CartContext";
import type { CartItem } from "../../src/context/CartContext";
import { SkeletonList } from "../../src/components/Skeleton";
import { showToast } from "../../src/utils/toast";

const CartItemComponent = memo(({ 
  item, 
  editingQtyId, 
  editingQtyVal, 
  handleDecrease, 
  handleAdd, 
  handleQtyFocus, 
  handleQtyBlur, 
  setEditingQtyVal, 
  editingQtyValRef,
  removeItem
}: any) => {
  return (
    <View className="bg-white rounded-3xl p-4 mb-4 border border-slate-100 shadow-[0_4px_16px_rgba(0,0,0,0.03)] flex-row gap-4">
      {/* Product Image */}
      <View className="w-24 h-24 rounded-2xl bg-slate-50 items-center justify-center border border-slate-100 p-2">
        <Image source={{ uri: item.image }} className="w-full h-full" resizeMode="contain" />
      </View>

      {/* Info & Controls */}
      <View className="flex-1 justify-between py-1">
        <View>
          <View className="flex-row justify-between items-start">
            <Text className="flex-1 text-[15px] font-bold text-slate-900 mr-2 leading-5" numberOfLines={2}>{item.name}</Text>
            <Pressable onPress={() => removeItem(item._id)}>
              <Ionicons name="close-circle" size={20} color="#cbd5e1" />
            </Pressable>
          </View>
          <Text className="text-[11px] font-bold text-slate-400 mt-1 uppercase tracking-tighter">₹{item.price} per unit</Text>
        </View>

        <View className="flex-row items-center justify-between">
          <Text className="text-lg font-black text-blue-600">₹{item.price * item.qty}</Text>
          
          <View className="flex-row items-center bg-slate-50 rounded-xl border border-slate-100 overflow-hidden">
            <Pressable onPress={() => handleDecrease(item)} className="p-2 border-r border-slate-100">
              <Ionicons name="remove" size={16} color="#3b82f6" />
            </Pressable>
            <TextInput
              value={editingQtyId === item._id ? editingQtyVal : String(item.qty)}
              onChangeText={(t) => {
                const v = t.replace(/\D/g, "").slice(0, 4);
                editingQtyValRef.current = v;
                setEditingQtyVal(v);
              }}
              onFocus={() => handleQtyFocus(item)}
              onBlur={() => handleQtyBlur(item)}
              keyboardType="number-pad"
              className="text-slate-900 text-sm font-black text-center min-w-[40px] px-1"
              maxLength={4}
            />
            <Pressable onPress={() => handleAdd(item)} className="p-2 border-l border-slate-100">
              <Ionicons name="add" size={16} color="#3b82f6" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
});

export default function Cart() {
  const insets = useSafeAreaInsets();
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyVal, setEditingQtyVal] = useState("");
  const editingQtyValRef = useRef("");
  const [refreshing, setRefreshing] = useState(false);

  const { items, updateItemQty, removeItem, clearCart, loading, refreshCart } = useCart();
  const { isAuthenticated, user } = useAuth();

  const { subtotal, deliveryFee, total } = useMemo(() => {
    const s = items.reduce((acc, i) => acc + i.price * i.qty, 0);
    const d = s > 0 ? (s > 500 ? 0 : 40) : 0;
    return { subtotal: s, deliveryFee: d, total: s + d };
  }, [items]);

  const handleCheckout = useCallback(() => {
    if (!isAuthenticated) {
      Alert.alert("Login Required", "Please login to checkout.", [
        { text: "Cancel", style: "cancel" },
        { text: "Login", onPress: () => router.push("/login") },
      ]);
      return;
    }
    if (user?.kyc !== "APPROVED") {
      const isPending = user?.kyc === "PENDING";
      if (isPending) {
        Alert.alert(
          "Under Review",
          "KYC Under Review - Please wait for admin approval.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "View Status", onPress: () => router.push("/kyc") },
          ]
        );
      } else {
        router.replace("/kyc?redirect=checkout");
      }
      return;
    }
    if (items.length === 0) {
      showToast("Please add items to your cart.", "info", "Empty Cart");
      return;
    }
    router.push("/checkout");
  }, [isAuthenticated, user, items.length]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshCart();
    setRefreshing(false);
  }, [refreshCart]);

  const confirmClearCart = useCallback(() => {
    Alert.alert("Clear Cart", "Are you sure you want to remove all items?", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear All", style: "destructive", onPress: clearCart },
    ]);
  }, [clearCart]);

  const handleDecrease = useCallback((item: CartItem) => {
    if (editingQtyId === item._id) setEditingQtyId(null);
    const minQty = item.minOrderQty ?? 1;
    const newQty = item.qty <= minQty ? 0 : item.qty - 1;
    updateItemQty(item._id, newQty);
  }, [editingQtyId, updateItemQty]);

  const handleAdd = useCallback((item: CartItem) => {
    if (user?.kyc !== "APPROVED") {
      const isPending = user?.kyc === "PENDING";
      Alert.alert(
        isPending ? "Under Review" : "KYC Required",
        isPending 
          ? "KYC Under Review - Please wait for admin approval."
          : "Complete KYC to modify cart.",
        [
          { text: "Cancel", style: "cancel" },
          { text: isPending ? "View Status" : "Complete KYC", onPress: () => router.push("/kyc") },
        ],
      );
      return;
    }
    if (editingQtyId === item._id) setEditingQtyId(null);
    updateItemQty(item._id, item.qty + 1);
  }, [user, editingQtyId, updateItemQty]);

  const handleQtyFocus = useCallback((item: CartItem) => {
    const val = String(item.qty);
    setEditingQtyId(item._id);
    setEditingQtyVal(val);
    editingQtyValRef.current = val;
  }, []);

  const handleQtyBlur = useCallback((item: CartItem) => {
    setEditingQtyId(null);
    const text = editingQtyValRef.current;
    const n = parseInt(text.replace(/\D/g, ""), 10);
    if (isNaN(n) || n < 0) {
      updateItemQty(item._id, 0);
      return;
    }
    const minQty = item.minOrderQty ?? 1;
    const clamped = n === 0 ? 0 : Math.min(9999, Math.max(minQty, n));
    updateItemQty(item._id, clamped);
  }, [updateItemQty]);

  const renderItem = useCallback(({ item }: { item: CartItem }) => (
    <CartItemComponent
      item={item}
      editingQtyId={editingQtyId}
      editingQtyVal={editingQtyVal}
      handleDecrease={handleDecrease}
      handleAdd={handleAdd}
      handleQtyFocus={handleQtyFocus}
      handleQtyBlur={handleQtyBlur}
      setEditingQtyVal={setEditingQtyVal}
      editingQtyValRef={editingQtyValRef}
      removeItem={removeItem}
    />
  ), [editingQtyId, editingQtyVal, handleDecrease, handleAdd, handleQtyFocus, handleQtyBlur, removeItem]);

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      {/* Header */}
      <View className="bg-white px-5 pb-4 border-b border-slate-100 flex-row items-end justify-between">
        <View>
          <Text className="text-3xl font-black text-slate-900">My Cart</Text>
          {items.length > 0 && (
            <Text className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              {items.length} {items.length === 1 ? 'Item' : 'Items'} Selected
            </Text>
          )}
        </View>
        {items.length > 0 && (
          <Pressable onPress={confirmClearCart} className="pb-1">
            <Text className="text-red-500 font-bold text-xs">Clear All</Text>
          </Pressable>
        )}
      </View>

      {loading && items.length === 0 ? (
        <View className="p-4"><SkeletonList count={4} hasImage /></View>
      ) : (
        <>
          <FlatList
            data={items}
            keyExtractor={(i) => i._id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[{ padding: 16, paddingBottom: 40 }, items.length === 0 && { flex: 1, justifyContent: 'center' }]}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center px-6">
                <View className="w-32 h-32 rounded-full bg-blue-50 items-center justify-center mb-6">
                  <Ionicons name="cart-outline" size={64} color="#3b82f6" />
                </View>
                <Text className="text-2xl font-black text-slate-900 text-center">Your cart is empty</Text>
                <Text className="text-slate-500 text-center mt-3 font-medium leading-6">
                  Looks like you haven't added anything yet. Explore our wide range of medicines!
                </Text>
                <Pressable
                  onPress={() => router.replace("/(tabs)")}
                  className="mt-10 bg-blue-600 px-10 py-4 rounded-2xl shadow-xl shadow-blue-200"
                >
                  <Text className="text-white font-black uppercase tracking-widest">Start Shopping</Text>
                </Pressable>
              </View>
            }
            renderItem={renderItem}
            extraData={[editingQtyId, editingQtyVal]}
            initialNumToRender={8}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={true}
            ListFooterComponent={<View className="h-10" />}
          />
          
          {/* Sticky Checkout Bar */}
          <View style={{ paddingBottom: insets.bottom + 16 }} className="pt-5 px-6 bg-white border-t border-slate-100 shadow-2xl">
            <Pressable
              onPress={handleCheckout}
              disabled={loading || items.length === 0}
              className={`flex-row items-center justify-between px-6 py-4 rounded-2xl bg-blue-600 shadow-xl shadow-blue-200 ${loading || items.length === 0 ? "opacity-70" : ""}`}
            >
              <View>
                <Text className="text-white font-black text-lg">₹{total}</Text>
                <Text className="text-blue-100 text-[10px] font-bold uppercase tracking-widest">Total Amount</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Text className="text-white font-black uppercase tracking-widest">{loading ? "Processing..." : "Checkout"}</Text>
                {!loading && <Ionicons name="arrow-forward" size={20} color="#fff" />}
              </View>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
