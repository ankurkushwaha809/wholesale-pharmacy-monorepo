import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getProducts } from "../src/api";
import { normalizeProducts, type AppProduct } from "../src/utils/product";
import { SkeletonList } from "../src/components/Skeleton";

function getSuggestionFromName(name: string): string {
  if (!name || typeof name !== "string") return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 2) return name.trim();
  return parts.slice(0, 2).join(" ");
}

function getPackSubtitle(p: AppProduct): string {
  const packing = p?.packing || "";
  const unit = p?.unit || "";
  if (packing) return packing;
  if (unit && unit !== "1 unit") return unit;
  return "";
}

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<AppProduct[]>([]);
  const [loading, setLoading] = useState(false);

  const searchProducts = useCallback(async (q: string) => {
    if (!q.trim()) {
      setProducts([]);
      return;
    }
    setLoading(true);
    try {
      const data = await getProducts({ search: q.trim() });
      setProducts(normalizeProducts(data));
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      searchProducts(query);
    }, 400);
    return () => clearTimeout(t);
  }, [query, searchProducts]);

  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    const arr: string[] = [];
    for (const p of products) {
      const s = getSuggestionFromName(p.name);
      if (s && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        arr.push(s);
        if (arr.length >= 5) break;
      }
    }
    return arr;
  }, [products]);

  const handleSuggestionPress = (s: string) => {
    setQuery(s);
  };

  const handleProductPress = (p: AppProduct) => {
    router.push(`/product/${p._id}`);
  };

  const handleViewAll = () => {
    // Already showing all results; could navigate to a full results screen or scroll
    // For now, no-op - we show all results inline
  };

  return (
    <View
      className="flex-1 bg-slate-50"
      style={{ paddingTop: insets.top }}
    >
      {/* Search bar */}
      <View className="px-5 py-4 bg-white border-b border-slate-100 shadow-sm">
        <View className="flex-row items-center bg-slate-100 rounded-2xl px-4 py-3.5 border border-slate-200">
          <Pressable onPress={() => router.back()} className="mr-3 p-1">
            <Ionicons name="arrow-back" size={24} color="#1e293b" />
          </Pressable>
          <TextInput
            placeholder="Search medicines, brands, health products..."
            placeholderTextColor="#94a3b8"
            value={query}
            onChangeText={setQuery}
            className="flex-1 text-base font-medium text-slate-900 p-0"
            autoFocus
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} className="ml-2 p-1">
              <Ionicons name="close-circle" size={22} color="#94a3b8" />
            </Pressable>
          ) : (
            <Ionicons name="search" size={22} color="#2563eb" style={{ marginLeft: 8 }} />
          )}
        </View>
      </View>

      {loading && query.trim() ? (
        <SkeletonList count={6} hasImage />
      ) : !query.trim() ? (
        <View className="flex-1 items-center justify-center py-20 px-10">
          <View className="w-24 h-24 rounded-full bg-primary-50 items-center justify-center mb-6">
            <Ionicons name="search" size={48} color="#2563eb" />
          </View>
          <Text className="text-xl font-black text-slate-900 text-center">
            Find what you need
          </Text>
          <Text className="mt-2 text-sm text-slate-500 text-center leading-relaxed">
            Search for medicines, health products, or brands to get started
          </Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        >
          {/* Suggestions */}
          {suggestions.length > 0 && (
            <View className="px-5 pt-6 pb-2">
              <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">
                Suggestions
              </Text>
              {suggestions.map((s, i) => (
                <Pressable
                  key={i}
                  onPress={() => handleSuggestionPress(s)}
                  className="flex-row items-center justify-between py-4 px-5 bg-white rounded-2xl border border-slate-100 mb-2 shadow-sm active:bg-primary-50"
                >
                  <Text className="font-bold text-slate-800">{s}</Text>
                  <Ionicons name="search" size={18} color="#2563eb" opacity={0.5} />
                </Pressable>
              ))}
            </View>
          )}

          {/* Product results */}
          <View className="px-5 pt-4 pb-4">
            {products.length > 0 && (
               <Text className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">
                  Matching Products
               </Text>
            )}
            {products.map((p) => (
              <Pressable
                key={p._id}
                onPress={() => handleProductPress(p)}
                className="flex-row items-center bg-white rounded-3xl border border-slate-100 p-4 mb-3 shadow-sm active:bg-slate-50"
              >
                <View className="w-16 h-16 rounded-2xl bg-slate-50 items-center justify-center border border-slate-100 overflow-hidden">
                  <Image
                    source={{ uri: p.image || "https://placehold.co/56?text=No+Image" }}
                    className="w-14 h-14"
                    resizeMode="contain"
                  />
                </View>
                <View className="flex-1 ml-4 min-w-0 pr-2">
                  <Text
                    numberOfLines={2}
                    className="font-bold text-slate-900 leading-tight"
                  >
                    {p.name}
                  </Text>
                  <View className="flex-row items-center mt-1">
                    <Text className="text-[10px] font-bold text-primary uppercase tracking-tight">
                       ₹{p.price}
                    </Text>
                    <View className="w-1 h-1 rounded-full bg-slate-300 mx-2" />
                    <Text className="text-[10px] font-medium text-slate-400">
                      {getPackSubtitle(p) || p.unit || "—"}
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#2563eb" opacity={0.3} />
              </Pressable>
            ))}
          </View>

          {products.length === 0 && query.trim().length > 0 && (
            <View className="py-20 items-center px-10">
              <View className="w-20 h-20 rounded-full bg-slate-100 items-center justify-center mb-6">
                <Ionicons name="search-outline" size={40} color="#94a3b8" />
              </View>
              <Text className="text-lg font-bold text-slate-900 text-center">No results found</Text>
              <Text className="mt-2 text-sm text-slate-500 text-center leading-relaxed">
                We couldn't find any products matching &quot;{query}&quot;. Please try a different keyword.
              </Text>
            </View>
          )}

          {products.length > 0 && (
            <View className="px-5 pb-8 mt-4">
              <Pressable
                onPress={handleViewAll}
                className="bg-primary/5 border border-primary/10 rounded-2xl py-4.5 items-center active:opacity-70"
              >
                <Text className="font-black text-primary uppercase tracking-widest text-xs">View all results</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
