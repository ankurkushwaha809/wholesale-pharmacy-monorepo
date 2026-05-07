import { Ionicons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { useCallback, useEffect } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { KycBanner } from "@/src/components/KycBanner";

const KYC_STATUS_LABELS: Record<string, { bg: string; text: string }> = {
  APPROVED: { bg: "bg-emerald-100", text: "text-emerald-700" },
  PENDING: { bg: "bg-amber-100", text: "text-amber-700" },
  REJECTED: { bg: "bg-red-100", text: "text-red-700" },
  BLANK: { bg: "bg-gray-100", text: "text-gray-600" },
};

export default function Profile() {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, logout, isLoading, refreshUser } = useAuth();

  const loadProfile = useCallback(() => {
    if (isAuthenticated) refreshUser();
  }, [isAuthenticated, refreshUser]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (isLoading) {
    return (
      <View
        style={{ paddingTop: insets.top }}
        className="flex-1 bg-slate-50 px-4 items-center justify-center"
      >
        <ActivityIndicator size="large" color="#2563eb" />
        <Text className="mt-3 text-base font-bold text-slate-500">Loading profile...</Text>
      </View>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <View
        style={{ paddingTop: insets.top + 24 }}
        className="flex-1 bg-slate-50 px-6"
      >
        <Text className="text-3xl font-black text-slate-900 mb-8">Profile</Text>

        <View className="bg-white rounded-[32px] p-8 items-center border border-slate-100 shadow-xl">
          <View className="w-[120px] h-[120px] rounded-full bg-primary-50 items-center justify-center mb-6 border border-primary-100">
            <Ionicons name="person-outline" size={64} color="#2563eb" />
          </View>

          <Text className="text-2xl font-black text-slate-900 mb-2 text-center">
            Welcome to Kuremedi
          </Text>

          <Text className="text-sm text-slate-500 text-center mb-8 leading-6 px-4">
            Join our community to access smart pricing, bulk medicines, and fast delivery for your pharmacy.
          </Text>

          <Pressable
            onPress={() => router.push("/login")}
            className="flex-row items-center bg-primary px-8 py-4 rounded-2xl shadow-lg shadow-primary/30 active:opacity-90"
          >
            <Text className="text-white font-black text-base mr-2 uppercase tracking-wider">
              Login to Continue
            </Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>
    );
  }

  const kycStatus = user.kyc || "BLANK";
  const kycColors = KYC_STATUS_LABELS[kycStatus] || KYC_STATUS_LABELS.BLANK;
  const displayName = user.name || "User";
  const displayPhone = user.phone ? `+91 ${user.phone}` : "";

  return (
    <ScrollView
      style={{ paddingTop: insets.top }}
      contentContainerStyle={{
        paddingBottom: insets.bottom + 24,
      }}
      showsVerticalScrollIndicator={false}
      className="flex-1 bg-slate-50 px-5"
    >
      <Text className="text-3xl font-black text-slate-900 mb-6">Profile</Text>

      {isAuthenticated && user ? (
        <>
          <KycBanner kyc={user.kyc} />

          {/* Profile Card */}
          <View className="bg-white rounded-[32px] p-6 mb-6 border border-slate-100 shadow-xl overflow-hidden">
            <View className="flex-row items-center">
              <View className="w-20 h-20 rounded-2xl bg-primary items-center justify-center shadow-lg shadow-primary/30">
                <Text className="text-white text-3xl font-black">
                  {(user.name || "U").charAt(0).toUpperCase()}
                </Text>
              </View>
              <View className="ml-4 flex-1">
                <Text className="text-xl font-black text-slate-900">{user.name || "User"}</Text>
                <View className="flex-row items-center mt-1">
                  <Ionicons name="call-outline" size={12} color="#64748b" />
                  <Text className="text-sm font-bold text-slate-500 ml-1">{user.phone ? `+91 ${user.phone}` : ""}</Text>
                </View>
                {user.email ? (
                  <View className="flex-row items-center mt-0.5">
                    <Ionicons name="mail-outline" size={12} color="#64748b" />
                    <Text className="text-sm font-medium text-slate-400 ml-1">{user.email}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* KYC Status */}
            <View className="mt-6 pt-6 border-t border-slate-50">
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    Identity Verification
                  </Text>
                  <Text className="text-sm font-bold text-slate-700 mt-0.5">KYC Status</Text>
                </View>
                <View className={`px-4 py-2 rounded-xl ${KYC_STATUS_LABELS[user.kyc || "BLANK"]?.bg || "bg-gray-100"} border border-black/5`}>
                  <Text className={`text-[10px] font-black uppercase tracking-wider ${KYC_STATUS_LABELS[user.kyc || "BLANK"]?.text || "text-gray-600"}`}>
                    {user.kyc || "BLANK"}
                  </Text>
                </View>
              </View>
              {user.referralCode ? (
                <View className="mt-4 bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-row items-center justify-between">
                  <Text className="text-[10px] font-bold text-slate-500">REFERRAL CODE</Text>
                  <Text className="text-sm font-black text-primary">{user.referralCode}</Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* User Menu Section */}
          <View className="bg-white rounded-[28px] overflow-hidden mb-6 border border-slate-100 shadow-xl">
            <Pressable
              onPress={() => router.push("/kyc")}
              className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="shield-checkmark" size={20} color="#2563eb" />
              </View>
              <Text className="flex-1 text-base font-bold text-slate-800">KYC Verification</Text>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </Pressable>

            <Pressable
              onPress={() => router.push("/wallet")}
              className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="wallet" size={20} color="#2563eb" />
              </View>
              <Text className="flex-1 text-base font-bold text-slate-800">My Wallet</Text>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </Pressable>

            <Pressable
              onPress={() => router.push("/refer-earn")}
              className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="gift" size={20} color="#2563eb" />
              </View>
              <Text className="flex-1 text-base font-bold text-slate-800">Refer & Earn</Text>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </Pressable>

            <Pressable
              onPress={() => router.push("/profile-edit")}
              className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="person" size={20} color="#2563eb" />
              </View>
              <Text className="flex-1 text-base font-bold text-slate-800">Edit Profile</Text>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </Pressable>

            <Pressable
              onPress={() => router.push("/orders")}
              className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
            >
              <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="receipt" size={20} color="#2563eb" />
              </View>
              <Text className="flex-1 text-base font-bold text-slate-800">Order History</Text>
              <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
            </Pressable>
          </View>
        </>
      ) : (
        /* Login Card for Guests */
        <View className="bg-white rounded-[32px] p-8 items-center border border-slate-100 shadow-xl mb-8">
          <View className="w-[100px] h-[100px] rounded-full bg-primary-50 items-center justify-center mb-6 border border-primary-100">
            <Ionicons name="person-outline" size={56} color="#2563eb" />
          </View>

          <Text className="text-xl font-black text-slate-900 mb-2 text-center">
            Welcome to Kuremedi
          </Text>

          <Text className="text-xs text-slate-500 text-center mb-8 leading-5 px-4">
            Login to access smart pricing, bulk orders, and manage your pharmacy business.
          </Text>

          <Pressable
            onPress={() => router.push("/login")}
            className="flex-row items-center bg-primary px-8 py-3.5 rounded-2xl shadow-lg shadow-primary/30 active:opacity-90"
          >
            <Text className="text-white font-black text-sm mr-2 uppercase tracking-wider">
              Login to Continue
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#fff" />
          </Pressable>
        </View>
      )}

      {/* Common Policy Section - Visible to All */}
      <Text className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3 ml-1">
        Help & Information
      </Text>
      <View className="bg-white rounded-[28px] overflow-hidden mb-6 border border-slate-100 shadow-xl">
        <Pressable
          onPress={() => router.push("/supports")}
          className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="chatbubbles" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">Support Center (Chat)</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>

        <Pressable
          onPress={() => router.push("/contact-us" as Href)}
          className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="headset" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">Contact Us (Info)</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>

        <Pressable
          onPress={() => router.push("/faq" as Href)}
          className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="help-circle" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">FAQs</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>

        <Pressable
          onPress={() => router.push("/privacy-policy" as Href)}
          className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="shield-half" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>

        <Pressable
          onPress={() => router.push("/terms-and-conditions" as Href)}
          className="flex-row items-center p-5 border-b border-slate-50 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="document-text" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">Terms of Service</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>

        <Pressable
          onPress={() => router.push("/cancellation-refund" as Href)}
          className="flex-row items-center p-5 active:bg-slate-50"
        >
          <View className="w-10 h-10 rounded-xl bg-slate-50 items-center justify-center mr-4">
            <Ionicons name="refresh-circle" size={20} color="#64748b" />
          </View>
          <Text className="flex-1 text-base font-bold text-slate-800">Cancellation & Refund</Text>
          <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
        </Pressable>
      </View>

      {/* Logout (Only if logged in) */}
      {isAuthenticated && (
        <Pressable
          onPress={logout}
          className="flex-row items-center justify-center py-5 rounded-[20px] bg-red-50 border border-red-100 active:bg-red-100 mb-8"
        >
          <Ionicons name="log-out" size={22} color="#ef4444" />
          <Text className="ml-2 text-base font-black text-red-600 uppercase tracking-widest">
            Logout Account
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}
