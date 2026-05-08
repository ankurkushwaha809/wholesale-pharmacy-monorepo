import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, useCallback, memo } from "react";
import {
  Alert,
  Dimensions,
  FlatList,
  Keyboard,
  Linking,
  Pressable,
  Text,
  View,
  ImageBackground,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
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

// Separate HeroBanner component to manage its own state independently
const HeroBanner = memo(({ bannerSlides }: { bannerSlides: BannerSlide[] }) => {
  const [bannerIndex, setBannerIndex] = useState(0);
  const bannerFlatListRef = useRef<FlatList>(null);
  const isDragging = useRef(false);

  const infiniteBanners = useMemo(() => {
    if (bannerSlides.length <= 1) return bannerSlides;
    return Array(10).fill(bannerSlides).flat();
  }, [bannerSlides]);

  useEffect(() => {
    if (infiniteBanners.length > bannerSlides.length) {
      const mid = Math.floor(infiniteBanners.length / 2 / bannerSlides.length) * bannerSlides.length;
      setTimeout(() => {
        bannerFlatListRef.current?.scrollToIndex({ index: mid, animated: false });
        setBannerIndex(mid);
      }, 100);
    }
  }, [bannerSlides.length]);

  useEffect(() => {
    if (!infiniteBanners.length || bannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      if (isDragging.current) return;
      setBannerIndex((prev) => {
        const next = (prev + 1) % infiniteBanners.length;
        bannerFlatListRef.current?.scrollToIndex({ index: next, animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [infiniteBanners.length, bannerSlides.length]);

  return (
    <View className="mt-4 mx-4 rounded-3xl overflow-hidden shadow-lg bg-slate-200" style={{ height: 180 }}>
      <FlatList
        ref={bannerFlatListRef}
        data={infiniteBanners}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => `banner-${i}`}
        onScrollBeginDrag={() => { isDragging.current = true; }}
        onScrollEndDrag={() => { isDragging.current = false; }}
        snapToInterval={BANNER_WIDTH}
        snapToAlignment="center"
        decelerationRate="fast"
        onMomentumScrollEnd={(e) => {
          const nextIndex = Math.round(e.nativeEvent.contentOffset.x / BANNER_WIDTH);
          setBannerIndex(nextIndex);
        }}
        getItemLayout={(_, index) => ({
          length: BANNER_WIDTH,
          offset: BANNER_WIDTH * index,
          index,
        })}
        renderItem={({ item }) => (
          <ImageBackground source={item.image} className="justify-center" style={{ width: BANNER_WIDTH, height: 180 }}>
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
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => {
                  if (!item.redirectUrl) return;
                  let target = item.redirectUrl;
                  if (target === '/products') target = '/search';
                  else if (target.startsWith('/products/')) {
                    const parts = target.split('/');
                    const id = parts[parts.length - 1];
                    target = `/product/${id}`;
                  }
                  else if (target === '/categories') target = '/all-categories';
                  else if (target === '/brands') target = '/all-brands';
                  else if (target === '/orders') target = '/orders';
                  
                  try {
                    router.push(target as any);
                  } catch (e) {
                    router.push('/search');
                  }
                }}
                style={{ backgroundColor: item.buttonColor }}
                className="mt-3 self-start px-4 py-1.5 rounded-lg"
              >
                <Text className="text-white text-[10px] font-black uppercase tracking-wider">{item.ctaText}</Text>
              </TouchableOpacity>
            </View>
          </ImageBackground>
        )}
      />
      {bannerSlides.length > 1 && (
        <View className="absolute bottom-3 left-0 right-0 flex-row justify-center gap-1.5">
          {bannerSlides.map((_, i) => (
            <View key={i} className={`h-1 rounded-full ${bannerIndex % bannerSlides.length === i ? "w-6 bg-white" : "w-1.5 bg-white/50"}`} />
          ))}
        </View>
      )}
    </View>
  );
});

// Reusable horizontal product section
const ProductSection = memo(({ 
  title, 
  products, 
  handleAddToCart, 
  updateItemQty, 
  getQty, 
  isInWishlist, 
  toggleWishlist,
  onQtyFocus,
  onQtyBlur,
  isEditingQty,
  editingQtyVal,
  setEditingQtyVal
}: any) => {
  return (
    <View>
      <View className="px-5 pt-2 pb-4">
        <Text className="text-xl font-black text-slate-900 tracking-tight">{title} ({products.length})</Text>
      </View>
      <FlatList
        horizontal
        data={products}
        keyExtractor={(p, idx) => `slider-${title}-${p._id}-${idx}`}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        renderItem={({ item }) => (
          <View style={{ width: 160 }}>
            <ProductCard
              product={item}
              qty={getQty(item._id)}
              wished={isInWishlist(item._id)}
              onAdd={() => handleAddToCart(item)}
              onIncrease={() => updateItemQty(item._id, getQty(item._id) + 1)}
              onDecrease={() => updateItemQty(item._id, Math.max(0, getQty(item._id) - 1))}
              onToggleWishlist={() => toggleWishlist({ _id: item._id, name: item.name, price: item.price, image: item.image, unit: item.unit })}
              onQtyFocus={() => onQtyFocus(item)}
              onQtyBlur={(val: string) => onQtyBlur(item, val)}
              isEditingQty={isEditingQty(item._id)}
              editingQtyVal={editingQtyVal}
              setEditingQtyVal={setEditingQtyVal}
            />
          </View>
        )}
      />
    </View>
  );
});

export default function Home() {
  const insets = useSafeAreaInsets();
  const { addItem, updateItemQty, items } = useCart();
  const { toggleWishlist, isInWishlist, items: wishlistItems } = useWishlist();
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

  const getQty = useCallback((id: string) => items.find((i) => i._id === id)?.qty ?? 0, [items]);

  const handleAddToCart = useCallback(async (item: AppProduct) => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (user?.kyc !== "APPROVED") {
      const isPending = user?.kyc === "PENDING";
      Alert.alert(
        isPending ? "Under Review" : "KYC Required",
        isPending 
          ? "KYC Under Review - Please wait for admin approval."
          : "Complete KYC verification to add items to cart.",
        [
          { text: "Cancel", style: "cancel" },
          { text: isPending ? "View Status" : "Complete KYC", onPress: () => router.push("/kyc") },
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
  }, [isAuthenticated, user, addItem]);

  const handleQtyBlur = useCallback((item: AppProduct, val: string) => {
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
  }, [updateItemQty]);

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

  const headerComponent = useMemo(() => (
    <View>
      <HeroBanner bannerSlides={bannerSlides} />

      {/* Enhanced Search Header */}
      <View className="px-5 py-4">
        <Pressable 
          onPress={() => router.push("/search")}
          className="flex-row items-center bg-white rounded-2xl px-4 py-3 shadow-md shadow-slate-100 border border-slate-100"
        >
          <Ionicons name="search" size={20} color="#64748b" />
          <Text className="ml-3 text-slate-400 font-medium text-sm">Search for medicines...</Text>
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
        {categories.slice(0, 8).map((cat, idx) => (
          <Pressable
            key={`cat-${cat._id}-${idx}`}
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
        keyExtractor={(b, idx) => `brand-${b._id}-${idx}`}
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

      <ProductSection 
        title="Best Selling" 
        products={bestSelling}
        handleAddToCart={handleAddToCart}
        updateItemQty={updateItemQty}
        getQty={getQty}
        isInWishlist={isInWishlist}
        toggleWishlist={toggleWishlist}
        onQtyFocus={(item: any) => {
          setEditingQtyId(item._id);
          setEditingQtyVal(String(getQty(item._id)));
        }}
        onQtyBlur={handleQtyBlur}
        isEditingQty={(id: string) => editingQtyId === id}
        editingQtyVal={editingQtyVal}
        setEditingQtyVal={setEditingQtyVal}
      />

      <ProductSection 
        title="New added medicine" 
        products={newArrivals}
        handleAddToCart={handleAddToCart}
        updateItemQty={updateItemQty}
        getQty={getQty}
        isInWishlist={isInWishlist}
        toggleWishlist={toggleWishlist}
        onQtyFocus={(item: any) => {
          setEditingQtyId(item._id);
          setEditingQtyVal(String(getQty(item._id)));
        }}
        onQtyBlur={handleQtyBlur}
        isEditingQty={(id: string) => editingQtyId === id}
        editingQtyVal={editingQtyVal}
        setEditingQtyVal={setEditingQtyVal}
      />
      <View className="px-5 pt-4 pb-2">
        <Text className="text-xl font-black text-slate-900 tracking-tight">Explore All Products ({allProducts.length})</Text>
        <Text className="text-xs font-medium text-slate-500">Discover our complete range of healthcare essentials</Text>
      </View>
    </View>
  ), [bannerSlides, categories, featuredProducts, bestSelling, newArrivals, allProducts.length, user, isAuthenticated, items, wishlistItems]);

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
        keyExtractor={(item, idx) => `all-prod-${item._id}-${idx}`}
        ListHeaderComponent={headerComponent}
        extraData={[items, wishlistItems, editingQtyId, editingQtyVal]}
        columnWrapperStyle={{ paddingHorizontal: 12, gap: 8 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews={true}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        onEndReached={loadMoreProducts}
        onEndReachedThreshold={0.3}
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
