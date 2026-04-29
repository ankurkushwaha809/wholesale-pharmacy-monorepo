import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  Linking,
  Pressable,
  Text,
  View,
  ImageBackground,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getProducts,
  getCategories,
  getBrands,
  getMarketingBanners,
} from "../../src/api";
import { useAuth } from "../../src/context/AuthContext";
import { useCart } from "../../src/context/CartContext";
import { useWishlist } from "../../src/context/WishlistContext";
import { normalizeProducts, type AppProduct } from "../../src/utils/product";
import { showToast } from "../../src/utils/toast";
import {
  normalizeCategories,
  type AppCategory,
} from "../../src/utils/category";
import { normalizeBrands, type AppBrand } from "../../src/utils/brand";
import { KycBanner } from "../../src/components/KycBanner";
import { ProductCard } from "../../src/components/ProductCard";
import {
  SkeletonBanner,
  SkeletonCategoryGrid,
  SkeletonBrandGrid,
  SkeletonProductRow,
} from "../../src/components/Skeleton";
import { API_UPLOAD_BASE } from "../../src/config";

const { width } = Dimensions.get("window");
const BANNER_WIDTH = width - 32;
const PAGE_SIZE = 20;

type BannerSlide = {
  image: { uri: string } | number;
  redirectUrl: string;
  ctaText: string;
  title: string;
  subtitle: string;
  textColor: string;
  subtitleColor: string;
  buttonColor: string;
};

const FALLBACK_BANNERS: BannerSlide[] = [
  {
    image: require("@/assets/banner.jpeg"),
    redirectUrl: "/all-categories",
    ctaText: "Shop now",
    title: "Trusted medicines,\ndelivered fast",
    subtitle: "Smart pricing for pharmacies and clinics",
    textColor: "#ffffff",
    subtitleColor: "#e2e8f0",
    buttonColor: "#2563eb",
  },
];

const resolveBannerImage = (image: unknown): string | null => {
  if (!image || typeof image !== "string") return null;
  const trimmed = image.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return `${API_UPLOAD_BASE}${trimmed}`;
  return `${API_UPLOAD_BASE}/${trimmed.replace(/^\/+/, "")}`;
};

const getHeadingLines = (rawTitle: string) => {
  const title = String(rawTitle || "").trim();
  if (!title) return [];
  if (title.includes("\n")) {
    return title.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2);
  }
  const words = title.split(/\s+/);
  if (words.length <= 3) return [title];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
};

export default function Home() {
  const insets = useSafeAreaInsets();
  const { addItem, updateItemQty, items } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { user, isAuthenticated } = useAuth();

  // Data States
  const [featuredProducts, setFeaturedProducts] = useState<AppProduct[]>([]);
  const [allProducts, setAllProducts] = useState<AppProduct[]>([]);
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [brands, setBrands] = useState<AppBrand[]>([]);
  const [bannerSlides, setBannerSlides] = useState<BannerSlide[]>(FALLBACK_BANNERS);
  
  // Loading & Pagination
  const [loadingHome, setLoadingHome] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  // Qty Editing State
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyVal, setEditingQtyVal] = useState("");

  const [bannerIndex, setBannerIndex] = useState(0);
  const bannerFlatListRef = useRef<FlatList>(null);

  const getQty = (id: string) => items.find((i) => i._id === id)?.qty ?? 0;

  const handleAddToCart = async (item: AppProduct) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (user?.kyc !== "APPROVED") {
      Alert.alert(
        "KYC Required",
        "Complete KYC verification to add items to cart.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Complete KYC", onPress: () => router.push("/kyc") },
        ],
      );
      return;
    }
    try {
      await addItem({ _id: item._id, name: item.name, price: item.price, image: item.image }, item.minOrderQty || 1);
      showToast("Added to cart");
    } catch {
      showToast("Could not add to cart", "error");
    }
  };

  const handleQtyBlur = (item: AppProduct, val: string) => {
    setEditingQtyId(null);
    const n = parseInt(val.replace(/\D/g, ""), 10);
    if (isNaN(n) || n < 0) {
      updateItemQty(item._id, 0);
      return;
    }
    const minQty = item.minOrderQty ?? 1;
    const max = item.stockQuantity ?? 9999;
    const clamped = n === 0 ? 0 : Math.min(max, Math.max(minQty, n));
    updateItemQty(item._id, clamped);
  };

  // Fetch All Data
  const fetchHomeData = useCallback(async (isRefreshing = false) => {
    if (isRefreshing) {
      setRefreshing(true);
    } else {
      setLoadingHome(true);
    }

    try {
      const [productsData, categoriesData, brandsData, bannersData] = await Promise.all([
        getProducts({ limit: PAGE_SIZE }),
        getCategories(),
        getBrands(),
        getMarketingBanners(),
      ]);

      const normProds = normalizeProducts(productsData);
      setFeaturedProducts(normProds);
      setAllProducts(normProds);
      setCategories(normalizeCategories(categoriesData));
      setBrands(normalizeBrands(brandsData));
      setPage(1);
      setHasMore(true);

      const activeBanners = Array.isArray(bannersData?.data)
        ? bannersData.data
            .map((banner: any) => {
              const imageUrl = resolveBannerImage(banner?.image);
              if (!imageUrl) return null;
              return {
                image: { uri: imageUrl },
                redirectUrl: String(banner?.redirectUrl || "").trim(),
                ctaText: String(banner?.ctaText || "Shop now").trim() || "Shop now",
                title: String(banner?.title || "").trim(),
                subtitle: String(banner?.subtitle || "").trim(),
                textColor: String(banner?.textColor || "#ffffff").trim() || "#ffffff",
                subtitleColor: String(banner?.subtitleColor || "#e2e8f0").trim() || "#e2e8f0",
                buttonColor: String(banner?.buttonColor || "#2563eb").trim() || "#2563eb",
              };
            })
            .filter(Boolean)
        : [];
      setBannerSlides(activeBanners.length ? activeBanners : FALLBACK_BANNERS);
    } catch (err) {
      console.error("Home data fetch error:", err);
      setBannerSlides(FALLBACK_BANNERS);
    } finally {
      setLoadingHome(false);
      setRefreshing(false);
    }
  }, []);

  const onRefresh = useCallback(() => {
    fetchHomeData(true);
  }, [fetchHomeData]);

  // Initial Fetch
  useEffect(() => {
    fetchHomeData();
  }, [fetchHomeData]);

  // Infinite Scroll Load More
  const loadMoreProducts = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const res = await getProducts({ limit: PAGE_SIZE, skip: (nextPage - 1) * PAGE_SIZE });
      const norm = normalizeProducts(res);
      if (norm.length === 0) {
        setHasMore(false);
      } else {
        setAllProducts((prev) => {
          const existingIds = new Set(prev.map(p => p._id));
          const newOnes = norm.filter(p => !existingIds.has(p._id));
          return [...prev, ...newOnes];
        });
        setPage(nextPage);
        if (norm.length < PAGE_SIZE) setHasMore(false);
      }
    } catch (e) {
      console.error("Load more failed", e);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page]);

  // Banner Auto-slide
  useEffect(() => {
    if (!bannerSlides.length || bannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex((prev) => {
        const next = (prev + 1) % bannerSlides.length;
        bannerFlatListRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [bannerSlides.length]);

  const bestSelling = useMemo(() => {
    return [...featuredProducts]
      .sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0))
      .slice(0, 20);
  }, [featuredProducts]);

  const newArrivals = useMemo(() => {
    return [...featuredProducts]
      .sort((a, b) => {
        const tA = new Date(a.createdAt ?? 0).getTime();
        const tB = new Date(b.createdAt ?? 0).getTime();
        return tB - tA;
      })
      .slice(0, 20);
  }, [featuredProducts]);

  const renderHeader = () => (
    <View>
      {/* Hero Banner Section */}
      <View className="mt-4 mx-4 rounded-3xl overflow-hidden shadow-lg bg-slate-200" style={{ height: 180 }}>
        <FlatList
          ref={bannerFlatListRef}
          data={bannerSlides}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, i) => `banner-${i}`}
          onMomentumScrollEnd={(e) => {
            setBannerIndex(Math.round(e.nativeEvent.contentOffset.x / BANNER_WIDTH));
          }}
          renderItem={({ item }) => (
            <ImageBackground source={item.image} className="justify-center" style={{ width: BANNER_WIDTH + 32, height: 180 }}>
               <View className="absolute inset-0 bg-black/20" />
               <View className="px-8 w-[65%]">
                  {getHeadingLines(item.title).map((line, i) => (
                    <Text key={i} style={{ color: item.textColor }} className="text-2xl font-black leading-tight uppercase">
                      {line}
                    </Text>
                  ))}
                  {!!item.subtitle && (
                    <Text style={{ color: item.subtitleColor }} className="text-[10px] font-bold mt-1 opacity-90" numberOfLines={2}>
                      {item.subtitle}
                    </Text>
                  )}
                  {!!item.ctaText && (
                    <Pressable
                      onPress={() => item.redirectUrl && router.push(item.redirectUrl as any)}
                      style={{ backgroundColor: item.buttonColor }}
                      className="mt-3 self-start px-4 py-1.5 rounded-lg"
                    >
                      <Text className="text-white text-[10px] font-black uppercase tracking-wider">{item.ctaText}</Text>
                    </Pressable>
                  )}
               </View>
            </ImageBackground>
          )}
        />
        {bannerSlides.length > 1 && (
          <View className="absolute bottom-3 left-0 right-0 flex-row justify-center gap-1.5">
            {bannerSlides.map((_, i) => (
              <View key={i} className={`h-1 rounded-full ${bannerIndex === i ? "w-6 bg-white" : "w-1.5 bg-white/50"}`} />
            ))}
          </View>
        )}
      </View>

      {/* Overlapping Search Bar */}
      <View className="px-4 -mt-7 z-50">
        <Pressable
          onPress={() => router.push("/search")}
          className="bg-white rounded-full flex-row items-center px-5 py-3.5 shadow-xl border border-slate-100"
        >
          <Ionicons name="search" size={20} color="#2563eb" />
          <Text className="flex-1 ml-3 text-slate-400 font-medium">Search medicines, brands, health products...</Text>
          <View className="bg-primary px-3 py-1.5 rounded-full">
             <Text className="text-white text-xs font-bold">Find</Text>
          </View>
        </Pressable>
      </View>

      {isAuthenticated && user && <KycBanner kyc={user.kyc} />}

      {/* Categories */}
      <View className="flex-row items-center justify-between px-5 pt-8 pb-4">
        <Text className="text-xl font-black text-slate-900 tracking-tight">Shop by Category</Text>
        <Pressable onPress={() => router.push("/all-categories")}>
          <Text className="text-primary text-sm font-bold">View All</Text>
        </Pressable>
      </View>
      <View className="flex-row flex-wrap px-4">
        {categories.slice(0, 8).map((cat) => (
          <Pressable
            key={cat._id}
            onPress={() => router.push({ pathname: "/category/[name]", params: { name: cat.name } })}
            className="w-[25%] items-center mb-6"
          >
            <View className="w-14 h-14 rounded-full bg-slate-50 items-center justify-center border border-slate-100 shadow-sm mb-2 overflow-hidden">
               <Image source={{ uri: cat.image }} className="w-8 h-8" resizeMode="contain" />
            </View>
            <Text numberOfLines={1} className="text-[10px] font-bold text-slate-600 px-1 text-center">{cat.name}</Text>
          </Pressable>
        ))}
      </View>

      {/* Brands */}
      <View className="flex-row items-center justify-between px-5 pt-2 pb-4">
        <Text className="text-xl font-black text-slate-900 tracking-tight">Top Brands</Text>
        <Pressable onPress={() => router.push("/all-brands")}>
          <Text className="text-primary text-sm font-bold">View All</Text>
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={brands.filter(b => b.isActive)}
        keyExtractor={b => b._id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: "/brand/[name]", params: { name: item.name } })}
            className="flex-row items-center bg-white border border-slate-100 rounded-2xl px-4 py-3 mr-3 shadow-sm min-w-[160px]"
          >
            <View className="w-10 h-10 bg-slate-50 rounded-lg items-center justify-center mr-3 border border-slate-100">
               <Image source={{ uri: item.logo }} className="w-7 h-7" resizeMode="contain" />
            </View>
            <View>
              <Text className="text-xs font-bold text-slate-800" numberOfLines={1}>{item.name}</Text>
              <Text className="text-[9px] font-medium text-slate-400">Trusted Partner</Text>
            </View>
          </Pressable>
        )}
      />

      {/* Best Selling Slider */}
      <View className="px-5 pt-2 pb-4">
        <Text className="text-xl font-black text-slate-900 tracking-tight">Best Selling ({bestSelling.length})</Text>
      </View>
      <FlatList
        horizontal
        data={bestSelling}
        keyExtractor={p => `best-${p._id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={{ width: 160 }} className="mr-3">
            <ProductCard
              product={item}
              qty={getQty(item._id)}
              wished={isInWishlist(item._id)}
              onAdd={() => handleAddToCart(item)}
              onIncrease={() => updateItemQty(item._id, getQty(item._id) + 1)}
              onDecrease={() => updateItemQty(item._id, Math.max(0, getQty(item._id) - 1))}
              onToggleWishlist={() => toggleWishlist({ _id: item._id, name: item.name, price: item.price, image: item.image, unit: item.unit })}
              onQtyFocus={() => {
                setEditingQtyId(item._id);
                setEditingQtyVal(String(getQty(item._id)));
              }}
              onQtyBlur={(val) => handleQtyBlur(item, val)}
              isEditingQty={editingQtyId === item._id}
              editingQtyVal={editingQtyVal}
              setEditingQtyVal={setEditingQtyVal}
            />
          </View>
        )}
      />

      {/* New Arrivals Slider */}
      <View className="px-5 pt-2 pb-4">
        <Text className="text-xl font-black text-slate-900 tracking-tight">New added medicine ({newArrivals.length})</Text>
      </View>
      <FlatList
        horizontal
        data={newArrivals}
        keyExtractor={p => `new-${p._id}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={{ width: 160 }} className="mr-3">
            <ProductCard
              product={item}
              qty={getQty(item._id)}
              wished={isInWishlist(item._id)}
              onAdd={() => handleAddToCart(item)}
              onIncrease={() => updateItemQty(item._id, getQty(item._id) + 1)}
              onDecrease={() => updateItemQty(item._id, Math.max(0, getQty(item._id) - 1))}
              onToggleWishlist={() => toggleWishlist({ _id: item._id, name: item.name, price: item.price, image: item.image, unit: item.unit })}
              onQtyFocus={() => {
                setEditingQtyId(item._id);
                setEditingQtyVal(String(getQty(item._id)));
              }}
              onQtyBlur={(val) => handleQtyBlur(item, val)}
              isEditingQty={editingQtyId === item._id}
              editingQtyVal={editingQtyVal}
              setEditingQtyVal={setEditingQtyVal}
            />
          </View>
        )}
      />

      {/* All Products Title */}
      <View className="px-5 pt-4 pb-2">
        <Text className="text-xl font-black text-slate-900 tracking-tight">Explore All Products ({allProducts.length})</Text>
        <Text className="text-xs font-medium text-slate-500">Discover our complete range of healthcare essentials</Text>
      </View>
    </View>
  );

  if (loadingHome) {
    return (
      <View className="flex-1 bg-white" style={{ paddingTop: insets.top }}>
        <SkeletonBanner />
        <View className="px-4 mt-8"><SkeletonCategoryGrid count={8} /></View>
        <View className="px-4 mt-8"><SkeletonBrandGrid count={4} /></View>
        <View className="px-4 mt-8"><SkeletonProductRow count={3} /></View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50" style={{ paddingTop: insets.top }}>
      {/* Fixed Mini Header */}
      <View className="px-5 py-3 bg-white flex-row items-center justify-between border-b border-slate-100">
        <Image source={require("@/assets/images/logo.png")} style={{ width: 120, height: 24 }} resizeMode="contain" />
        <Pressable onPress={() => router.push("/notifications")} className="w-10 h-10 items-center justify-center rounded-full bg-slate-50">
           <Ionicons name="notifications-outline" size={22} color="#64748b" />
        </Pressable>
      </View>

      <FlatList
        data={allProducts}
        numColumns={2}
        keyExtractor={(item) => `all-prod-${item._id}`}
        ListHeaderComponent={renderHeader}
        columnWrapperStyle={{ paddingHorizontal: 12, gap: 8 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onEndReached={loadMoreProducts}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <View style={{ flex: 1, marginBottom: 8 }}>
            <ProductCard
              product={item}
              qty={getQty(item._id)}
              wished={isInWishlist(item._id)}
              onAdd={() => handleAddToCart(item)}
              onIncrease={() => updateItemQty(item._id, getQty(item._id) + 1)}
              onDecrease={() => updateItemQty(item._id, Math.max(0, getQty(item._id) - 1))}
              onToggleWishlist={() => toggleWishlist({ _id: item._id, name: item.name, price: item.price, image: item.image, unit: item.unit })}
              onQtyFocus={() => {
                setEditingQtyId(item._id);
                setEditingQtyVal(String(getQty(item._id)));
              }}
              onQtyBlur={(val) => handleQtyBlur(item, val)}
              isEditingQty={editingQtyId === item._id}
              editingQtyVal={editingQtyVal}
              setEditingQtyVal={setEditingQtyVal}
            />
          </View>
        )}
        ListFooterComponent={() => (
          loadingMore ? (
            <View className="py-8"><ActivityIndicator color="#2563eb" /></View>
          ) : null
        )}
      />
    </View>
  );
}
