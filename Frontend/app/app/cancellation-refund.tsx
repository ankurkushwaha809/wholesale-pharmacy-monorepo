import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, Text, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { getPolicies } from "@/src/api";

export default function CancellationRefund() {
  const insets = useSafeAreaInsets();
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPolicies()
      .then((d) => setContent(d?.refund?.content || ""))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const htmlContent = `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
        <style>
          body { font-family: -apple-system, system-ui; padding: 20px; color: #333; line-height: 1.6; }
          h1 { font-size: 24px; color: #000; margin-bottom: 16px; }
          h2 { color: #000; font-size: 20px; margin-top: 24px; }
          p { font-size: 15px; margin-bottom: 16px; color: #555; }
          ul { padding-left: 20px; }
          li { margin-bottom: 8px; font-size: 15px; color: #555; }
        </style>
      </head>
      <body>
        ${content || "<p>Loading policy...</p>"}
      </body>
    </html>
  `;

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-white">
      <View className="flex-row items-center px-4 py-3 bg-white border-b border-gray-200">
        <Pressable onPress={() => router.back()} hitSlop={12} className="p-1">
          <Ionicons name="chevron-back" size={28} color="#111" />
        </Pressable>
        <Text className="flex-1 text-lg font-semibold text-black text-center -ml-6">
          Cancellation & Refund
        </Text>
        <View className="w-9" />
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0d9488" />
        </View>
      ) : (
        <WebView
          originWhitelist={["*"]}
          source={{ html: htmlContent }}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}
