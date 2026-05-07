import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, ScrollView, Text, View, ActivityIndicator, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPolicies } from "@/src/api";

const TINT = "#0d9488";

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

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff', paddingTop: insets.top }}>
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={TINT} />
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          {/* Header */}
          <View style={{ 
            backgroundColor: '#ffffff', 
            borderBottomColor: '#f1f5f9', 
            borderBottomWidth: 1, 
            flexDirection: 'row', 
            alignItems: 'center', 
            paddingHorizontal: 16, 
            paddingVertical: 12 
          }}>
            <Pressable onPress={() => router.back()} hitSlop={12} style={{ padding: 4 }}>
              <Ionicons name="chevron-back" size={28} color="#1e293b" />
            </Pressable>
            <Text style={{ 
              flex: 1, 
              fontSize: 18, 
              fontWeight: '700', 
              color: '#0f172a', 
              textAlign: 'center', 
              marginRight: 32 
            }}>
              Contact Support
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 32,
              paddingBottom: insets.bottom + 24,
            }}
            showsVerticalScrollIndicator={false}
          >
            {/* Intro Section */}
            <View style={{ alignItems: 'center', marginBottom: 32 }}>
              <View style={{ 
                width: 80, 
                height: 80, 
                borderRadius: 24, 
                backgroundColor: '#f0fdfa', 
                borderColor: '#ccfbf1', 
                borderWidth: 1, 
                alignItems: 'center', 
                justifyContent: 'center', 
                marginBottom: 16,
                shadowColor: '#0d9488',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 3
              }}>
                <Ionicons name="headset" size={40} color={TINT} />
              </View>
              <Text style={{ fontSize: 24, fontWeight: '800', color: '#0f172a', marginBottom: 8 }}>Get in Touch</Text>
              <Text style={{ fontSize: 14, color: '#64748b', textAlign: 'center', paddingHorizontal: 20, lineHeight: 20 }}>
                Our agent support team is available to help you with your referrals, earnings, and KYC queries.
              </Text>
            </View>

            {/* Contact Info Card */}
            <View style={{ 
              backgroundColor: '#ffffff', 
              borderRadius: 24, 
              padding: 24, 
              borderWidth: 1, 
              borderColor: '#f1f5f9',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.05,
              shadowRadius: 10,
              elevation: 2,
              marginBottom: 24
            }}>
              {/* Email */}
              <Pressable onPress={handleEmail} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#eff6ff', alignItems: 'center', justifyContent: 'center', marginRight: 16 }}>
                  <Ionicons name="mail" size={24} color="#2563eb" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Email Us</Text>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: '#1e293b' }}>{contact?.email || "agents@kuremedi.com"}</Text>
                </View>
              </Pressable>

              {/* Phone */}
              <Pressable onPress={handleCall} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#ecfdf5', alignItems: 'center', justifyContent: 'center', marginRight: 16 }}>
                  <Ionicons name="call" size={24} color="#059669" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Call Us</Text>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: '#1e293b' }}>{contact?.phone || "+91 85278 46863"}</Text>
                </View>
              </Pressable>

              {/* Hours */}
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24 }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#fffbeb', alignItems: 'center', justifyContent: 'center', marginRight: 16 }}>
                  <Ionicons name="time" size={24} color="#d97706" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Office Hours</Text>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: '#1e293b' }}>{contact?.hours || "Mon–Sat: 10AM–7PM"}</Text>
                </View>
              </View>

              {/* Address */}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', marginRight: 16 }}>
                  <Ionicons name="location" size={24} color="#64748b" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 2 }}>Head Office</Text>
                  <Text style={{ fontSize: 14, fontWeight: '500', color: '#475569', lineHeight: 20 }}>{contact?.address || "Sector 62, Noida, Uttar Pradesh, India"}</Text>
                </View>
              </View>
            </View>

            {/* Live Chat Card */}
            <View style={{ 
              backgroundColor: '#0f172a', 
              borderRadius: 24, 
              padding: 24, 
              alignItems: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.2,
              shadowRadius: 12,
              elevation: 5
            }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(13, 148, 136, 0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                <Ionicons name="chatbubbles" size={24} color="#2dd4bf" />
              </View>
              <Text style={{ fontSize: 18, fontWeight: '700', color: '#ffffff', marginBottom: 8 }}>Instant Chat Support</Text>
              <Text style={{ fontSize: 13, color: '#94a3b8', textAlign: 'center', marginBottom: 24, lineHeight: 18 }}>
                Facing issues with a specific referral? Use our in-app chat for priority resolution.
              </Text>
              <Pressable 
                onPress={() => router.push("/supports")}
                style={({ pressed }) => ({
                  backgroundColor: '#0d9488',
                  paddingHorizontal: 32,
                  paddingVertical: 14,
                  borderRadius: 12,
                  opacity: pressed ? 0.9 : 1,
                  width: '100%',
                  alignItems: 'center'
                })}
              >
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14, textTransform: 'uppercase', letterSpacing: 1 }}>Start Chat</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}
