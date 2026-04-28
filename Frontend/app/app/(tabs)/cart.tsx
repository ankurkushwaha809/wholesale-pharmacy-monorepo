import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Alert, FlatList, Image, Pressable, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../src/context/AuthContext";
import { useCart } from "../../src/context/CartContext";
import type { CartItem } from "../../src/context/CartContext";
import { SkeletonList } from "../../src/components/Skeleton";
import { showToast } from "../../src/utils/toast";

export default function Cart() {
  const insets = useSafeAreaInsets();
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyVal, setEditingQtyVal] = useState("");
  const editingQtyValRef = useRef("");

  const { items, updateItemQty, removeItem, loading } = useCart();
  const { isAuthenticated, user } = useAuth();

  const total = items.reduce((s, i) => s + i.price * i.qty, 0);

  const handleCheckout = () => {
    if (!isAuthenticated) {
      Alert.alert("Login Required", "Please login to checkout.", [
        { text: "Cancel", style: "cancel" },
        { text: "Login", onPress: () => router.push("/login") },
      ]);
      return;
    }
    if (user?.kyc !== "APPROVED") {
      router.replace("/kyc?redirect=checkout");
      return;
    }
    if (items.length === 0) {
      showToast("Please add items to your cart.", "info", "Empty Cart");
      return;
    }
    router.push("/checkout");
  };

  const handleDecrease = (item: CartItem) => {
    if (editingQtyId === item._id) setEditingQtyId(null);
    const minQty = item.minOrderQty ?? 1;
    const newQty = item.qty <= minQty ? 0 : item.qty - 1;
    updateItemQty(item._id, newQty);
  };

  const handleAdd = (item: CartItem) => {
    if (user?.kyc !== "APPROVED") {
      Alert.alert("KYC Required", "Complete KYC to modify cart.", [
        { text: "OK", onPress: () => router.push("/kyc") },
      ]);
      return;
    }
    if (editingQtyId === item._id) setEditingQtyId(null);
    updateItemQty(item._id, item.qty + 1);
  };

  const handleQtyFocus = (item: CartItem) => {
    const val = String(item.qty);
    setEditingQtyId(item._id);
    setEditingQtyVal(val);
    editingQtyValRef.current = val;
  };

  const handleQtyBlur = (item: CartItem) => {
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
  };

  return (
    <View
      style={{ paddingTop: insets.top + 16 }}
      className="flex-1 bg-slate-50"
    >
      <View className="px-5 mb-6">
        <Text className="text-3xl font-black text-slate-900">My Cart</Text>
        {items.length > 0 && (
          <Text className="text-sm font-medium text-slate-500 mt-1">
            {items.length} product{items.length !== 1 ? "s" : ""} ready for checkout
          </Text>
        )}
      </View>

      {loading && items.length === 0 ? (
        <SkeletonList count={4} hasImage />
      ) : items.length === 0 ? (
        <View className="flex-1 items-center justify-center px-10">
          <View className="w-28 h-28 rounded-full bg-primary-50 items-center justify-center border border-primary-100">
            <Ionicons name="cart-outline" size={56} color="#2563eb" />
          </View>
          <Text className="mt-6 text-xl font-black text-slate-900">
            Your cart is empty
          </Text>
          <Text className="mt-2 text-sm text-slate-500 text-center leading-relaxed">
            Looks like you haven't added anything to your cart yet. Explore our pharmacy today!
          </Text>
          <Pressable
            onPress={() => router.replace("/(tabs)")}
            style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
            className="mt-8 bg-primary px-8 py-4 rounded-2xl shadow-lg shadow-primary/30"
          >
            <Text className="text-white font-black uppercase tracking-wider">Start Shopping</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <FlatList
            data={items}
            keyExtractor={(i) => i._id}
            showsVerticalScrollIndicator={false}
            className="flex-1"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
            renderItem={({ item }) => (
              <View className="flex-row items-center bg-white rounded-3xl p-4 mb-4 shadow-sm border border-slate-100">
                <View className="w-24 h-24 rounded-2xl bg-slate-50 items-center justify-center border border-slate-100 overflow-hidden">
                  <Image
                    source={{ uri: item.image }}
                    className="w-20 h-20"
                    resizeMode="contain"
                  />
                </View>

                <View className="flex-1 ml-4 pr-1">
                  <Text
                    className="text-base font-bold text-slate-800 leading-tight"
                    numberOfLines={2}
                  >
                    {item.name}
                  </Text>
                  <Text className="text-xs font-medium text-slate-400 mt-1">
                    ₹{item.price} per unit
                  </Text>
                  <Text className="text-lg font-black text-primary mt-1">
                    ₹{item.price * item.qty}
                  </Text>
                </View>

                <View className="items-end gap-3">
                  <View className="flex-row items-center bg-primary-50 border border-primary-200 rounded-2xl overflow-hidden shadow-sm">
                    <Pressable
                      onPress={() => handleDecrease(item)}
                      disabled={loading}
                      style={({ pressed }) => [
                        { opacity: loading ? 0.5 : pressed ? 0.7 : 1 },
                      ]}
                      className="px-3 py-2.5"
                    >
                      <Ionicons name="remove" size={18} color="#2563eb" />
                    </Pressable>

                    <TextInput
                      value={
                        editingQtyId === item._id
                          ? editingQtyVal
                          : String(item.qty)
                      }
                      onChangeText={(t) => {
                        const v = t.replace(/\D/g, "").slice(0, 4);
                        editingQtyValRef.current = v;
                        setEditingQtyVal(v);
                      }}
                      onFocus={() => handleQtyFocus(item)}
                      onBlur={() => handleQtyBlur(item)}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      className="text-primary text-base font-black text-center min-w-[36px] py-2 px-0"
                      maxLength={4}
                    />

                    <Pressable
                      onPress={() => handleAdd(item)}
                      disabled={loading}
                      style={({ pressed }) => [
                        { opacity: loading ? 0.5 : pressed ? 0.7 : 1 },
                      ]}
                      className="px-3 py-2.5"
                    >
                      <Ionicons name="add" size={18} color="#2563eb" />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => removeItem(item._id)}
                    disabled={loading}
                    style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                    className="flex-row items-center bg-red-50 px-3 py-1.5 rounded-xl border border-red-100"
                  >
                    <Ionicons name="trash-outline" size={14} color="#ef4444" />
                    <Text className="ml-1 text-[10px] font-bold text-red-600 uppercase tracking-tight">
                      Remove
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
          
          <View
            style={{ paddingBottom: insets.bottom + 16 }}
            className="pt-6 border-t border-slate-100 bg-white/95 px-6 shadow-2xl"
          >
            <View className="flex-row items-center justify-between mb-6">
              <View>
                 <Text className="text-slate-400 font-bold uppercase text-[10px] tracking-widest">Order Total</Text>
                 <Text className="text-3xl font-black text-slate-900">₹{total}</Text>
              </View>
              <View className="bg-primary-50 px-4 py-2 rounded-2xl border border-primary-100">
                 <Text className="text-primary font-black text-xs">{items.length} {items.length === 1 ? 'Product' : 'Products'}</Text>
              </View>
            </View>

            <Pressable
              onPress={handleCheckout}
              disabled={loading || items.length === 0}
              style={({ pressed }) => [
                {
                  opacity:
                    loading || items.length === 0 ? 0.7 : pressed ? 0.9 : 1,
                },
              ]}
              className="flex-row items-center justify-between px-6 py-4.5 rounded-[20px] bg-primary shadow-xl shadow-primary/30"
            >
              <Text className="text-lg font-black text-white uppercase tracking-widest">
                {loading ? "Processing..." : "Proceed to Checkout"}
              </Text>
              {!loading && items.length > 0 && (
                <Ionicons name="chevron-forward" size={24} color="#fff" />
              )}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
