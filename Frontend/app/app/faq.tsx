import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState, useEffect } from "react";
import { Pressable, ScrollView, Text, View, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getPolicies } from "@/src/api";

export default function FAQ() {
  const insets = useSafeAreaInsets();
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const [activeCategory, setActiveCategory] = useState("All");

  useEffect(() => {
    getPolicies()
      .then((d) => setFaqs(d?.faq || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = ["All", ...Array.from(new Set(faqs.map((f) => f.category).filter(Boolean)))];

  const filtered = faqs.filter(
    (item) => activeCategory === "All" || item.category === activeCategory
  );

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
          FAQ
        </Text>
        <View className="w-9" />
      </View>

      <View className="bg-white border-b border-gray-100 py-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {categories.map((cat: any) => {
            const isActive = activeCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => {
                  setActiveCategory(cat);
                  setExpandedIndex(null);
                }}
                className={`px-4 py-1.5 rounded-full border ${
                  isActive
                    ? "bg-[#0d9488] border-[#0d9488]"
                    : "bg-gray-50 border-gray-200"
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    isActive ? "text-white" : "text-gray-600"
                  }`}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 20,
          paddingBottom: insets.bottom + 24,
        }}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length > 0 ? (
          filtered.map((item, index) => {
            const isExpanded = expandedIndex === index;
            return (
              <Pressable
                key={index}
                onPress={() => setExpandedIndex(isExpanded ? null : index)}
                className="bg-white rounded-xl mb-3 border border-gray-200 overflow-hidden active:opacity-95"
              >
                <View className="flex-row items-center justify-between p-4">
                  <Text
                    className="flex-1 text-base font-semibold text-black pr-2"
                    numberOfLines={isExpanded ? undefined : 2}
                  >
                    {item.q}
                  </Text>
                  <Ionicons
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    size={22}
                    color="#0d9488"
                  />
                </View>
                {isExpanded && (
                  <View className="px-4 pb-4 pt-0">
                    <Text className="text-sm text-gray-600 leading-5">
                      {item.a}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })
        ) : (
          <View className="py-20 items-center">
            <Ionicons name="help-circle-outline" size={48} color="#cbd5e1" />
            <Text className="text-gray-400 font-medium mt-4">
              No questions found in this category.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
