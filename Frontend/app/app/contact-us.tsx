import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, ScrollView, Text, View, ActivityIndicator, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPolicies } from "@/src/api";

export default function ContactUs() {
  const insets = useSafeAreaInsets();
  const [contact, setContact] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPolicies()
      .then((d) => setContact(d?.contact))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleCall = () => {
    if (contact?.phone) Linking.openURL(`tel:${contact.phone}`);
  };

  const handleEmail = () => {
    if (contact?.email) Linking.openURL(`mailto:${contact.email}`);
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator size="large" color="#0d9488" />
      </View>
    );
  }

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-[#f8faf8]">
      <View className="flex-row items-center px-4 py-3 bg-white border-b border-gray-200">
        <Pressable onPress={() => router.back()} hitSlop={12} className="p-1">
          <Ionicons name="chevron-back" size={28} color="#111" />
        </Pressable>
        <Text className="flex-1 text-lg font-semibold text-black text-center -ml-6">
          Contact Us
        </Text>
        <View className="w-9" />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 24,
          paddingBottom: insets.bottom + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center mb-8">
          <View className="w-20 h-20 rounded-3xl bg-teal-50 items-center justify-center mb-4">
            <Ionicons name="headset" size={40} color="#0d9488" />
          </View>
          <Text className="text-2xl font-black text-slate-900">Get in Touch</Text>
          <Text className="text-slate-500 text-center mt-2 px-6">
            Our support team is here to help you with your orders and queries.
          </Text>
        </View>

        <View className="bg-white rounded-[24px] p-6 border border-slate-100 shadow-sm mb-6">
          <Pressable onPress={handleEmail} className="flex-row items-center mb-6">
            <View className="w-12 h-12 rounded-2xl bg-blue-50 items-center justify-center mr-4">
              <Ionicons name="mail" size={24} color="#2563eb" />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest">Email Us</Text>
              <Text className="text-base font-bold text-slate-800">{contact?.email || "support@kuremedi.com"}</Text>
            </View>
          </Pressable>

          <Pressable onPress={handleCall} className="flex-row items-center mb-6">
            <View className="w-12 h-12 rounded-2xl bg-green-50 items-center justify-center mr-4">
              <Ionicons name="call" size={24} color="#10b981" />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest">Call Us</Text>
              <Text className="text-base font-bold text-slate-800">{contact?.phone || "+91 85278 46863"}</Text>
            </View>
          </Pressable>

          <View className="flex-row items-center mb-6">
            <View className="w-12 h-12 rounded-2xl bg-amber-50 items-center justify-center mr-4">
              <Ionicons name="time" size={24} color="#d97706" />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest">Operating Hours</Text>
              <Text className="text-base font-bold text-slate-800">{contact?.hours || "Mon–Sat: 10AM–7PM"}</Text>
            </View>
          </View>

          <View className="flex-row items-center">
            <View className="w-12 h-12 rounded-2xl bg-slate-50 items-center justify-center mr-4">
              <Ionicons name="location" size={24} color="#64748b" />
            </View>
            <View className="flex-1">
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-widest">Office Address</Text>
              <Text className="text-sm font-medium text-slate-600 mt-1 leading-5">{contact?.address || "Sector 62, Noida, Uttar Pradesh, India"}</Text>
            </View>
          </View>
        </View>

        <View className="bg-teal-600 rounded-[24px] p-6 items-center">
          <Text className="text-white text-lg font-bold mb-2">Need Instant Help?</Text>
          <Text className="text-teal-100 text-center text-sm mb-6 leading-5">
            Start a live chat with our support team for quick resolution of your queries.
          </Text>
          <Pressable 
            onPress={() => router.push("/supports")}
            className="bg-white px-8 py-3 rounded-xl shadow-lg"
          >
            <Text className="text-teal-700 font-bold">Start Live Chat</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
