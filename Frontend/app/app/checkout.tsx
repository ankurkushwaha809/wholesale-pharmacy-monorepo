import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  View,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import WebView from "react-native-webview";
import { useAuth } from "@/src/context/AuthContext";
import { useCart } from "@/src/context/CartContext";
import {
  getAddresses,
  createPaymentOrder,
  verifyPayment,
  addAddress,
  getWallet,
  deleteAddress,
} from "@/src/api";
import { showToast } from "@/src/utils/toast";
import SearchablePicker from "@/src/components/SearchablePicker";
import { INDIAN_STATES, STATE_CITIES } from "@/src/utils/locations";

type AddressType = {
  _id: string;
  label?: string;
  shopName?: string;
  address: string;
  city: string;
  state?: string;
  pincode: string;
  phone: string;
  isDefault?: boolean;
};

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated } = useAuth();
  const { items, clearCart, loading: cartLoading } = useCart();

  const [addresses, setAddresses] = useState<AddressType[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<AddressType | null>(null);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [notes, setNotes] = useState("");
  const [placing, setPlacing] = useState(false);
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWalletAmount, setUseWalletAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "online">("online");
  const [paymentWebView, setPaymentWebView] = useState<{
    keyId: string;
    razorpayOrderId: string;
    amount: number;
    orderId: string;
  } | null>(null);

  const [newAddr, setNewAddr] = useState({
    address: "",
    city: "",
    state: "",
    pincode: "",
    phone: user?.phone || "",
    shopName: "",
  });

  const [pickerVisible, setPickerVisible] = useState<"state" | "city" | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    getAddresses()
      .then((res) => {
        const data = (res as { data?: AddressType[] })?.data ?? [];
        setAddresses(data);
        const def = data.find((a) => a.isDefault) ?? data[0];
        setSelectedAddress(def ?? null);
      })
      .catch(() => setAddresses([]));
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    getWallet()
      .then((w) => {
        const bal = w?.balance ?? 0;
        setWalletBalance(bal);
        if (bal > 0) {
          setPaymentMethod("wallet");
          // Initial useWalletAmount will be set by the useEffect below or by the derived razorpayAmount
        }
      })
      .catch(() => setWalletBalance(0));
  }, [isAuthenticated]);

  useEffect(() => {
    const orderTotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    if (paymentMethod === "wallet") {
      let amountToUse = Math.min(walletBalance, orderTotal);
      const remaining = orderTotal - amountToUse;

      // Razorpay minimum amount is ₹1.00 (100 paise)
      // If we're not covering the whole total, remaining must be at least ₹1.00
      if (remaining > 0 && remaining < 1.00) {
        amountToUse = Math.max(0, orderTotal - 1.00);
      }
      setUseWalletAmount(amountToUse);
    } else {
      setUseWalletAmount(0);
    }
  }, [paymentMethod, walletBalance, items]);

  const { total, maxWalletUse, razorpayAmount } = useMemo(() => {
    const s = items.reduce((acc, i) => acc + i.price * i.qty, 0);
    const m = Math.min(walletBalance, s);
    const r = Math.max(0, s - useWalletAmount);
    return { total: s, maxWalletUse: m, razorpayAmount: r };
  }, [items, walletBalance, useWalletAmount]);

  const handleAddAddress = useCallback(async () => {
    const cleanAddress = newAddr.address.trim();
    const cleanCity = newAddr.city.trim();
    const cleanState = newAddr.state.trim();
    const cleanPincode = newAddr.pincode.trim();
    const cleanPhone = newAddr.phone.trim();

    if (!cleanAddress || !cleanCity || !cleanState || !cleanPincode || !cleanPhone) {
      Alert.alert("Required", "Please fill all required fields");
      return;
    }

    if (!/^\d{6}$/.test(cleanPincode)) {
      Alert.alert("Error", "Invalid Pincode. Must be exactly 6 digits.");
      return;
    }

    if (!/^\d{10}$/.test(cleanPhone)) {
      Alert.alert("Error", "Invalid Phone Number. Must be exactly 10 digits.");
      return;
    }

    try {
      const res = await addAddress({
        address: cleanAddress,
        city: cleanCity,
        state: cleanState,
        pincode: cleanPincode,
        phone: cleanPhone,
        shopName: newAddr.shopName || undefined,
      });
      const added = (res as { address?: AddressType })?.address;
      if (added) {
        setAddresses((prev) => [...prev, added]);
        setSelectedAddress(added);
        setShowAddAddress(false);
        setNewAddr({
          address: "",
          city: "",
          state: "",
          pincode: "",
          phone: user?.phone || "",
          shopName: "",
        });
      }
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.message || "Failed to add address";
      Alert.alert("Error", msg);
    }
  }, [newAddr, user, addAddress]);

  const handleDeleteAddress = useCallback((id: string) => {
    Alert.alert(
      "Delete Address",
      "Are you sure you want to delete this address? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            try {
              await deleteAddress(id);
              setAddresses(prev => prev.filter(a => a._id !== id));
              if (selectedAddress?._id === id) setSelectedAddress(null);
              showToast("Address deleted");
            } catch (err) {
              Alert.alert("Error", "Failed to delete address");
            }
          }
        },
      ]
    );
  }, [selectedAddress?._id, deleteAddress]);

  const getErrorMessage = (err: unknown): string => {
    const e = err as any;
    return e?.response?.data?.message || e?.response?.data?.error || e?.message || "Failed to place order";
  };

  const handlePaymentWebViewMessage = useCallback(async (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.cancelled || data.error) {
        setPaymentWebView(null);
        setPlacing(false);
        if (data.error) Alert.alert("Payment Failed", data.error);
        return;
      }
      if (!paymentWebView || !data.razorpay_payment_id || !data.razorpay_signature) return;
      
      await verifyPayment({
        razorpayOrderId: paymentWebView.razorpayOrderId,
        razorpayPaymentId: data.razorpay_payment_id,
        razorpaySignature: data.razorpay_signature,
      });
      
      setPaymentWebView(null);
      setPlacing(false);
      Alert.alert("Success", "Payment successful! Order placed.");
      await clearCart();
      router.replace("/(tabs)");
    } catch (err) {
      setPaymentWebView(null);
      setPlacing(false);
      Alert.alert("Error", getErrorMessage(err));
    }
  }, [paymentWebView, clearCart]);

  const handlePlaceOrder = useCallback(async () => {
    if (!selectedAddress) {
      Alert.alert("Address", "Please select or add a shipping address");
      return;
    }
    
    const shippingAddress = {
      shopName: selectedAddress.shopName || "Address",
      address: selectedAddress.address,
      city: selectedAddress.city,
      state: selectedAddress.state || "",
      pincode: selectedAddress.pincode,
      phone: selectedAddress.phone,
    };

    if (items.length === 0) {
      Alert.alert("Cart", "Your cart is empty");
      return;
    }

    const walletToUse = Math.min(useWalletAmount, maxWalletUse);

    const proceedWithOrder = async () => {
      setPlacing(true);
      try {
        const res = (await createPaymentOrder({
          shippingAddress,
          notes: notes.trim() || undefined,
          walletAmount: walletToUse,
        })) as any;

        if (res.paidByWallet) {
          Alert.alert("Success", "Order placed successfully using wallet!");
          await clearCart();
          router.replace("/(tabs)");
          return;
        }

        if (!res.razorpayOrderId || !res.keyId) {
          Alert.alert("Error", "Payment configuration missing on server.");
          setPlacing(false);
          return;
        }

        const amountInPaise = Math.round((res.amount ?? razorpayAmount) * 100);
        setPaymentWebView({
          keyId: res.keyId,
          razorpayOrderId: res.razorpayOrderId,
          amount: amountInPaise,
          orderId: res.orderId ?? "",
        });
      } catch (err: unknown) {
        Alert.alert("Error", getErrorMessage(err));
        setPlacing(false);
      }
    };

    if (razorpayAmount === 0 && walletToUse > 0) {
      Alert.alert(
        "Confirm Order",
        `Are you sure you want to pay ₹${walletToUse.toFixed(2)} from your wallet?`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Confirm", onPress: proceedWithOrder }
        ]
      );
    } else {
      await proceedWithOrder();
    }
  }, [selectedAddress, items, useWalletAmount, maxWalletUse, notes, createPaymentOrder, razorpayAmount, clearCart]);

  if (!isAuthenticated) {
    router.replace("/login");
    return null;
  }

  if (user?.kyc !== "APPROVED") {
    router.replace("/kyc?redirect=checkout");
    return null;
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      {/* Header */}
      <View className="flex-row items-center px-4 py-4 bg-white border-b border-slate-100 shadow-sm">
        <Pressable onPress={() => router.back()} className="p-1">
          <Ionicons name="chevron-back" size={28} color="#1e293b" />
        </Pressable>
        <Text className="flex-1 text-xl font-bold text-slate-900 ml-2">Checkout</Text>
        <View className="flex-row items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-full">
           <Ionicons name="shield-checkmark" size={14} color="#2563eb" />
           <Text className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Secure</Text>
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}>
        {/* Address Section */}
        <View className="mt-4 px-4">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-lg font-black text-slate-900">1. Shipping Address</Text>
            {!showAddAddress && (
              <Pressable onPress={() => setShowAddAddress(true)}>
                <Text className="text-blue-600 font-bold text-sm">Add New</Text>
              </Pressable>
            )}
          </View>

          {showAddAddress ? (
            <View className="bg-white rounded-[28px] p-6 border border-blue-100 shadow-sm">
              <View className="gap-4">
                <TextInput placeholder="Shop Name (Optional)" value={newAddr.shopName} onChangeText={t => setNewAddr(p => ({ ...p, shopName: t }))} className="bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 font-medium" />
                <TextInput placeholder="Street Address" value={newAddr.address} onChangeText={t => setNewAddr(p => ({ ...p, address: t }))} className="bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 font-medium" />
                <View className="flex-row gap-3">
                  <Pressable 
                    onPress={() => setPickerVisible("state")}
                    className="flex-1 bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 justify-center"
                  >
                    <Text className={`font-medium ${newAddr.state ? "text-slate-900" : "text-slate-400"}`}>
                      {newAddr.state || "State *"}
                    </Text>
                  </Pressable>
                  <Pressable 
                    onPress={() => setPickerVisible("city")}
                    className="flex-1 bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 justify-center"
                  >
                    <Text className={`font-medium ${newAddr.city ? "text-slate-900" : "text-slate-400"}`}>
                      {newAddr.city || "City *"}
                    </Text>
                  </Pressable>
                </View>
                <View className="flex-row gap-3">
                  <TextInput 
                    placeholder="Pincode *" 
                    value={newAddr.pincode} 
                    onChangeText={t => setNewAddr(p => ({ ...p, pincode: t.replace(/\D/g, "") }))} 
                    keyboardType="number-pad" 
                    maxLength={6}
                    className="flex-1 bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 font-medium" 
                  />
                  <TextInput 
                    placeholder="Phone *" 
                    value={newAddr.phone} 
                    onChangeText={t => setNewAddr(p => ({ ...p, phone: t.replace(/\D/g, "") }))} 
                    keyboardType="phone-pad" 
                    maxLength={10}
                    className="flex-1 bg-slate-50 rounded-2xl px-5 py-4 border border-slate-100 font-medium" 
                  />
                </View>
              </View>
              <View className="flex-row gap-3 mt-6">
                <Pressable onPress={handleAddAddress} className="flex-1 bg-blue-600 py-4 rounded-2xl items-center shadow-lg shadow-blue-200">
                  <Text className="text-white font-bold">Save Address</Text>
                </Pressable>
                <Pressable onPress={() => setShowAddAddress(false)} className="flex-1 bg-slate-100 py-4 rounded-2xl items-center">
                  <Text className="text-slate-600 font-bold">Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            addresses.map(a => (
              <Pressable
                key={a._id}
                onPress={() => setSelectedAddress(a)}
                className={`flex-row items-center p-5 rounded-[24px] border-2 mb-3 ${selectedAddress?._id === a._id ? "border-blue-600 bg-blue-50" : "border-slate-100 bg-white"}`}
              >
                <View className={`w-10 h-10 rounded-full items-center justify-center mr-4 ${selectedAddress?._id === a._id ? "bg-blue-600" : "bg-slate-50"}`}>
                  <Ionicons name="location" size={20} color={selectedAddress?._id === a._id ? "#fff" : "#94a3b8"} />
                </View>
                <View className="flex-1 mr-2">
                  <Text className="font-bold text-slate-900 text-sm" numberOfLines={1}>{a.shopName || "Home Address"}</Text>
                  <Text className="text-slate-500 mt-0.5 text-xs font-medium leading-4" numberOfLines={2}>{a.address}, {a.city}, {a.state} {a.pincode}</Text>
                  <Text className="text-slate-700 mt-1 text-[11px] font-black">{a.phone}</Text>
                </View>
                <View className="flex-row items-center gap-3">
                  <Pressable 
                    onPress={() => handleDeleteAddress(a._id)}
                    hitSlop={8}
                    className="w-8 h-8 items-center justify-center rounded-full bg-red-50"
                  >
                    <Ionicons name="trash-outline" size={16} color="#ef4444" />
                  </Pressable>
                  <Ionicons 
                    name={selectedAddress?._id === a._id ? "radio-button-on" : "radio-button-off"} 
                    size={22} 
                    color={selectedAddress?._id === a._id ? "#2563eb" : "#e2e8f0"} 
                  />
                </View>
              </Pressable>
            ))
          )}
        </View>

        {/* Payment Method Section */}
        <View className="mt-8 px-4">
          <Text className="text-lg font-black text-slate-900 mb-4">2. Payment Method</Text>
          
          <View className="gap-3">
            {/* Wallet Option */}
            <Pressable
              onPress={() => setPaymentMethod("wallet")}
              className={`rounded-[24px] p-5 border-2 shadow-sm ${paymentMethod === "wallet" ? "border-blue-600 bg-blue-50" : "bg-white border-slate-100"}`}
            >
              <View className="flex-row items-center">
                <View className={`w-12 h-12 rounded-2xl items-center justify-center mr-4 ${paymentMethod === "wallet" ? "bg-blue-600" : "bg-slate-50"}`}>
                  <Ionicons name="wallet" size={24} color={paymentMethod === "wallet" ? "#fff" : "#94a3b8"} />
                </View>
                <View className="flex-1">
                  <Text className="font-black text-slate-900 text-base">Wallet Payment</Text>
                  <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                    Available: ₹{walletBalance.toFixed(2)}
                  </Text>
                </View>
                <Ionicons 
                  name={paymentMethod === "wallet" ? "radio-button-on" : "radio-button-off"} 
                  size={24} 
                  color={paymentMethod === "wallet" ? "#2563eb" : "#e2e8f0"} 
                />
              </View>

              {paymentMethod === "wallet" && (
                <View className="mt-4 pt-4 border-t border-blue-100">
                  {useWalletAmount >= total ? (
                    <View className="flex-row items-center gap-2 bg-emerald-50 p-3 rounded-xl">
                      <Ionicons name="checkmark-circle" size={18} color="#059669" />
                      <Text className="text-emerald-700 text-xs font-bold flex-1">Full payment via Wallet balance</Text>
                    </View>
                  ) : (
                    <View>
                      <View className="flex-row justify-between mb-2 items-center">
                        <Text className="text-xs text-slate-500 font-medium flex-1 mr-2">Wallet Usage</Text>
                        <Text className="text-xs font-bold text-slate-900">-₹{useWalletAmount.toFixed(2)}</Text>
                      </View>
                      <View className="flex-row justify-between bg-blue-50 p-3 rounded-xl items-center">
                        <Text className="text-xs text-blue-700 font-bold flex-1 mr-2">Remaining via Online</Text>
                        <Text className="text-xs font-black text-blue-700">₹{razorpayAmount.toFixed(2)}</Text>
                      </View>
                    </View>
                  )}
                </View>
              )}
            </Pressable>

            {/* Online Option */}
            <Pressable
              onPress={() => setPaymentMethod("online")}
              className={`rounded-[24px] p-5 border-2 shadow-sm ${paymentMethod === "online" ? "border-blue-600 bg-blue-50" : "bg-white border-slate-100"}`}
            >
              <View className="flex-row items-center">
                <View className={`w-12 h-12 rounded-2xl items-center justify-center mr-4 ${paymentMethod === "online" ? "bg-blue-600" : "bg-slate-50"}`}>
                  <Ionicons name="card" size={24} color={paymentMethod === "online" ? "#fff" : "#94a3b8"} />
                </View>
                <View className="flex-1">
                  <Text className="font-black text-slate-900 text-base">Online Payment</Text>
                  <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                    UPI, Cards, Net Banking
                  </Text>
                </View>
                <Ionicons 
                  name={paymentMethod === "online" ? "radio-button-on" : "radio-button-off"} 
                  size={24} 
                  color={paymentMethod === "online" ? "#2563eb" : "#e2e8f0"} 
                />
              </View>
            </Pressable>
          </View>
        </View>


        {/* Order Summary Section */}
        <View className="mt-8 px-4">
          <Text className="text-lg font-black text-slate-900 mb-4">3. Order Summary</Text>
          <View className="bg-white rounded-[28px] p-5 shadow-sm border border-slate-100">
            {items.map((i, index) => (
              <View key={i._id} className={`flex-row items-center py-3 ${index !== items.length - 1 ? "border-b border-slate-50" : ""}`}>
                <Image source={{ uri: i.image }} className="w-12 h-12 rounded-xl bg-slate-50" resizeMode="contain" />
                <View className="flex-1 ml-4">
                  <Text numberOfLines={1} className="font-bold text-slate-900 text-sm">{i.name}</Text>
                  <Text className="text-xs text-slate-400 mt-0.5">₹{i.price} x {i.qty}</Text>
                </View>
                <Text className="font-black text-slate-900 text-sm">₹{i.price * i.qty}</Text>
              </View>
            ))}
            
            <View className="mt-4 p-4 bg-slate-50 rounded-2xl">
               <TextInput
                 value={notes}
                 onChangeText={setNotes}
                 placeholder="Add delivery instructions or notes..."
                 placeholderTextColor="#94a3b8"
                 className="text-xs font-medium text-slate-700"
                 multiline
               />
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={{ paddingBottom: insets.bottom + 16 }} className="absolute bottom-0 left-0 right-0 bg-white border-t border-slate-100 p-4 shadow-2xl">
         <View className="flex-row justify-between items-end mb-4">
            <View>
               <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Payable</Text>
               <View className="flex-row items-center gap-2">
                  <Text className="text-2xl font-black text-slate-900">₹{(razorpayAmount > 0 ? razorpayAmount : total).toFixed(2)}</Text>
                  {useWalletAmount > 0 && (
                    <View className="bg-emerald-50 px-2 py-0.5 rounded-md">
                       <Text className="text-[10px] font-bold text-emerald-600">WALLET APPLIED</Text>
                    </View>
                  )}
               </View>
            </View>
            <View className="items-end">
               <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{items.length} ITEMS</Text>
               <Text className="text-xs text-slate-500 font-bold">Incl. GST</Text>
            </View>
         </View>

         <Pressable
           onPress={handlePlaceOrder}
           disabled={placing || !selectedAddress}
           className={`py-5 rounded-[24px] items-center flex-row justify-center gap-3 shadow-xl ${placing || !selectedAddress ? "bg-slate-200" : "bg-blue-600 shadow-blue-200"}`}
         >
           {placing ? (
             <ActivityIndicator color="#fff" />
           ) : (
             <>
               <Text className="text-white font-black text-lg">Place Order</Text>
               <Ionicons name="arrow-forward" size={20} color="#fff" />
             </>
           )}
         </Pressable>
      </View>

      <Modal visible={!!paymentWebView} animationType="slide" transparent>
        <View className="flex-1 bg-black/60">
          <View className="flex-1 mt-20 bg-white rounded-t-[40px] overflow-hidden">
            <View className="flex-row items-center justify-between px-6 py-5 border-b border-slate-100">
              <Text className="text-xl font-black text-slate-900">Complete Payment</Text>
              <Pressable onPress={() => { setPaymentWebView(null); setPlacing(false); }} className="w-10 h-10 rounded-full bg-slate-50 items-center justify-center">
                <Ionicons name="close" size={24} color="#1e293b" />
              </Pressable>
            </View>
            {paymentWebView && (
              <WebView
                source={{
                  html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px;font-family:system-ui">
                  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
                  <script>
                  (function(){
                    var opts={
                      key:"${paymentWebView.keyId}",
                      amount:${paymentWebView.amount},
                      currency:"INR",
                      order_id:"${paymentWebView.razorpayOrderId}",
                      name:"Kuremedi",
                      description:"Secure Order Payment",
                      handler:function(res){ window.ReactNativeWebView.postMessage(JSON.stringify(res)); },
                      modal:{ondismiss:function(){ window.ReactNativeWebView.postMessage(JSON.stringify({cancelled:true})); }}
                    };
                    new Razorpay(opts).open();
                  })();
                  </script>
                  <p style="color:#64748b;text-align:center;margin-top:40px;font-weight:500">Redirecting to secure gateway...</p>
                  </body></html>`,
                }}
                onMessage={handlePaymentWebViewMessage}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </View>
      </Modal>

      <SearchablePicker
        visible={pickerVisible === "state"}
        title="Select State"
        options={INDIAN_STATES}
        selectedValue={newAddr.state}
        onSelect={(val) => setNewAddr(p => ({ ...p, state: val, city: "" }))}
        onClose={() => setPickerVisible(null)}
      />
      <SearchablePicker
        visible={pickerVisible === "city"}
        title="Select City"
        options={STATE_CITIES[newAddr.state] || []}
        selectedValue={newAddr.city}
        onSelect={(val) => setNewAddr(p => ({ ...p, city: val }))}
        onClose={() => setPickerVisible(null)}
      />
    </View>
  );
}
