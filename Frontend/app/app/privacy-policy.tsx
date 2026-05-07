import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, Text, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { getPolicies } from "@/src/api";

export default function PrivacyPolicy() {
  const insets = useSafeAreaInsets();
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPolicies()
      .then((d) => setContent(d?.privacy?.content || ""))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const htmlContent = `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&display=swap');
          * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
          body { 
            font-family: 'Outfit', -apple-system, sans-serif; 
            padding: 20px; 
            color: #475569; 
            line-height: 1.6; 
            background-color: #ffffff;
            margin: 0;
            width: 100%;
            overflow-x: hidden;
            word-wrap: break-word;
          }
          h1 { font-size: 22px; color: #0f172a; margin-bottom: 16px; font-weight: 800; line-height: 1.2; }
          h2 { 
            color: #0f172a; 
            font-size: 18px; 
            font-weight: 800;
            margin-top: 28px; 
            margin-bottom: 10px;
            letter-spacing: -0.01em;
            line-height: 1.3;
          }
          p { 
            font-size: 14px; 
            margin-bottom: 16px; 
          }
          ul { 
            padding-left: 18px; 
            margin-bottom: 20px;
          }
          li { 
            margin-bottom: 8px; 
            font-size: 14px; 
          }
          strong { 
            color: #1e293b; 
            font-weight: 600;
          }
          .last-updated {
            font-size: 11px;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            margin-bottom: 30px;
            display: block;
            border-bottom: 1px solid #f1f5f9;
            padding-bottom: 10px;
          }
        </style>
      </head>
      <body>
        <span class="last-updated">Last Updated: ${new Date().toLocaleDateString('en-IN', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
        ${content || "<p>Loading policy content...</p>"}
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
          Privacy Policy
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
