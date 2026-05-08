import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
  Share,
  TextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getProductById, getProducts } from "../../src/api";
import { useAuth } from "../../src/context/AuthContext";
import { useCart } from "../../src/context/CartContext";
import { normalizeProductDetail, normalizeProducts } from "../../src/utils/product";
import type { ProductDetail, AppProduct } from "../../src/utils/product";
import { SkeletonProductDetail } from "../../src/components/Skeleton";
import { showToast } from "../../src/utils/toast";
import { checkServiceability } from "../../src/api";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

function InfoBlock({ title, content, icon, children }: { title: string; content?: string; icon: any; children?: React.ReactNode }) {
  if (!content && !children) return null;
  return (
    <View className="bg-white rounded-[24px] p-5 mb-4 border border-slate-100">
      <View className="flex-row items-center mb-3">
        <Ionicons name={icon} size={18} color="#2563eb" />
        <Text className="ml-2 text-sm font-black text-slate-800">{title}</Text>
      </View>
      {content ? (
        <Text className="text-sm text-slate-500 leading-6 font-medium">{content}</Text>
      ) : null}
      {children}
    </View>
  );
}

function SimilarProductCard({ item }: { item: AppProduct }) {
  return (
    <Pressable 
      onPress={() => router.push(`/product/${item._id}`)}
      className="w-[160px] bg-white rounded-2xl p-3 mr-4 border border-slate-100"
    >
      <View className="h-28 w-full rounded-xl bg-slate-50 items-center justify-center mb-2">
        <Image source={{ uri: item.image }} className="w-full h-full" resizeMode="contain" />
      </View>
      <Text className="text-[11px] font-bold text-slate-900 mb-1" numberOfLines={2}>{item.name}</Text>
      <Text className="text-xs font-black text-blue-600">₹{item.price}</Text>
    </Pressable>
  );
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { addItem } = useCart();
  const { user, isAuthenticated } = useAuth();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isWished, setIsWished] = useState(false);
  const [similarProducts, setSimilarProducts] = useState<AppProduct[]>([]);
  const [pincode, setPincode] = useState("");
  const [serviceability, setServiceability] = useState<any>(null);
  const [checkingPincode, setCheckingPincode] = useState(false);

  const handleCheckPincode = async () => {
    if (pincode.length !== 6) {
      showToast("Enter valid 6-digit pincode", "error");
      return;
    }
    setCheckingPincode(true);
    try {
      const res = await checkServiceability(pincode, product?.weight || 0.5);
      setServiceability(res);
    } catch (err: any) {
      setServiceability({ error: err.message || "Failed to check serviceability" });
    } finally {
      setCheckingPincode(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProductById(id)
      .then((data) => {
        const p = normalizeProductDetail(data) ?? null;
        setProduct(p);
        if (p?.minOrderQty && p.minOrderQty > 1) setQty(p.minOrderQty);
        if (p?.categoryName) {
           getProducts({ category: p.categoryName, limit: 10 })
             .then(res => {
                const normalized = normalizeProducts(res);
                setSimilarProducts(normalized.filter(x => x._id !== p._id));
             })
             .catch(() => {});
        }
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading && id) {
    return (
      <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
        <SkeletonProductDetail />
      </View>
    );
  }

  if (!id || !product) return null;

  const minQty = product.minOrderQty ?? 1;
  const maxQty = Math.min(product.stockQuantity ?? 9999, 999);
  const imageList = product.images?.length ? product.images : [product.image].filter(Boolean);
  const discount = product.discountPercent ?? (product.mrp ? Math.round((1 - product.price / product.mrp) * 100) : 0);
  const total = product.price * qty;
  const savings = (product.mrp || product.price) - product.price;

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${product.name} on Kuremedi! Only ₹${product.price}. https://kuremedi.com/products/${id}`,
      });
    } catch (error) { console.log(error); }
  };

  const handleAddToCart = async (goToCheckout = false) => {
    if (!isAuthenticated) return router.push("/login");
    if (user?.kyc !== "APPROVED") {
      const isPending = user?.kyc === "PENDING";
      Alert.alert(
        isPending ? "Under Review" : "KYC Required",
        isPending 
          ? "KYC Under Review - Please wait for admin approval."
          : "Complete KYC verification to order.",
        [
          { text: "Cancel", style: "cancel" },
          { text: isPending ? "View Status" : "Complete KYC", onPress: () => router.push("/kyc") },
        ],
      );
      return;
    }
    try {
      await addItem({ _id: product._id, name: product.name, price: product.price, image: product.image }, qty);
      showToast(goToCheckout ? "Redirecting..." : "Added to cart");
      if (goToCheckout) router.push("/checkout");
      else router.back();
    } catch { showToast("Could not add to cart.", "error"); }
  };

  return (
    <View style={{ paddingTop: insets.top }} className="flex-1 bg-slate-50">
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-4 bg-white border-b border-slate-100 z-50">
        <Pressable onPress={() => router.back()} className="w-10 h-10 items-center justify-center">
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </Pressable>
        <Text className="text-sm font-bold text-slate-900 tracking-tight">Product Detail</Text>
        <View className="flex-row gap-2">
          <Pressable onPress={handleShare} className="w-10 h-10 items-center justify-center">
            <Ionicons name="share-social-outline" size={22} color="#1e293b" />
          </Pressable>
          <Pressable onPress={() => setIsWished(!isWished)} className="w-10 h-10 items-center justify-center">
            <Ionicons name={isWished ? "heart" : "heart-outline"} size={24} color={isWished ? "#ef4444" : "#1e293b"} />
          </Pressable>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1">
        {/* Gallery */}
        <View className="bg-white rounded-b-[32px] pb-6 border-b border-slate-100">
          <ScrollView 
            horizontal 
            pagingEnabled 
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => setActiveSlide(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH))}
            scrollEventThrottle={16}
          >
            {imageList.map((uri, idx) => (
              <View key={idx} style={{ width: SCREEN_WIDTH, height: 320 }} className="items-center justify-center px-10">
                <Image source={{ uri }} className="w-full h-full" resizeMode="contain" />
              </View>
            ))}
          </ScrollView>
          <View className="flex-row justify-center items-center gap-2 mt-2">
            {imageList.map((_, idx) => (
              <View key={idx} className={`rounded-full ${activeSlide === idx ? "w-6 h-1.5 bg-blue-600" : "w-1.5 h-1.5 bg-slate-200"}`} />
            ))}
          </View>
        </View>

        {/* Content Section */}
        <View className="px-5 mt-4">
           {/* Badges & Title */}
           <View className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
              <View className="flex-row items-center gap-2 mb-3">
                 <View className="bg-blue-600 px-2 py-0.5 rounded-md">
                    <Text className="text-[9px] font-black text-white uppercase tracking-widest">Highly Rated</Text>
                 </View>
                 <Text className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">HSN {product.hsnCode || "3004"}</Text>
              </View>
              <Text className="text-2xl font-black text-slate-900 leading-[32px]">{product.name}</Text>
              <Text className="text-sm font-bold text-blue-600 mt-2 uppercase">{product.brandName || "Lucent Biotech Limited"}</Text>
              <Text className="text-xs text-slate-400 mt-1 font-medium">{product.unit || '1 unit'}</Text>

              {/* Pricing Grid */}
              <View className="mt-8 pt-8 border-t border-slate-50">
                 <View className="flex-row justify-between mb-4">
                    <View>
                       <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">MRP</Text>
                       <Text className="text-lg font-bold text-slate-900">₹{product.mrp?.toFixed(2) || product.price.toFixed(2)}</Text>
                    </View>
                    <View className="items-end">
                       <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Selling Price</Text>
                       <Text className="text-lg font-bold text-slate-400 text-right line-through">₹{product.price.toFixed(2)}</Text>
                    </View>
                 </View>

                 <View className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
                    <View className="flex-row justify-between items-center mb-1">
                       <Text className="text-emerald-700 text-[10px] font-black uppercase tracking-widest">Discounted Price</Text>
                       <View className="bg-emerald-600 px-2 py-0.5 rounded-md">
                          <Text className="text-white text-[9px] font-black">{discount}% OFF</Text>
                       </View>
                    </View>
                    <Text className="text-4xl font-black text-emerald-600">₹{product.price.toFixed(2)}</Text>
                    <Text className="text-[9px] font-bold text-emerald-500/70 mt-1.5">Save ₹{savings.toFixed(2)} • GST added at checkout</Text>
                 </View>
              </View>

              {/* Quantity Selector moved here for better layout */}
              <View className="mt-6 pt-6 border-t border-slate-50 flex-row items-center justify-between">
                 <View>
                    <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Select Quantity</Text>
                    <Text className="text-xs text-slate-500 font-medium">Minimum {minQty} unit(s)</Text>
                 </View>
                 <View className="bg-slate-100 flex-row items-center rounded-2xl p-1 border border-slate-200">
                    <Pressable onPress={() => setQty(q => Math.max(minQty, q - 1))} className="w-10 h-10 items-center justify-center bg-white rounded-xl shadow-sm">
                       <Ionicons name="remove" size={18} color="#1e293b" />
                    </Pressable>
                    <Text className="px-5 font-black text-slate-900 text-base">{qty}</Text>
                    <Pressable onPress={() => setQty(q => Math.min(maxQty, q + 1))} className="w-10 h-10 items-center justify-center bg-blue-600 rounded-xl shadow-sm">
                       <Ionicons name="add" size={18} color="#fff" />
                    </Pressable>
                 </View>
              </View>
           </View>

           {/* Feature Banners */}
           <View className="flex-row gap-3 mt-4">
              <View className="flex-1 bg-emerald-50/50 p-4 rounded-3xl border border-emerald-100 flex-row items-center gap-2">
                 <Ionicons name="shield-checkmark" size={18} color="#059669" />
                 <Text className="text-[9px] font-black text-emerald-700 uppercase">100% Genuine</Text>
              </View>
              <View className="flex-1 bg-sky-50/50 p-4 rounded-3xl border border-sky-100 flex-row items-center gap-2">
                 <Ionicons name="airplane" size={18} color="#0284c7" />
                 <Text className="text-[9px] font-black text-sky-700 uppercase">Fast Delivery</Text>
              </View>
           </View>

           {/* Details Sections */}
           <View className="mt-6">
              <InfoBlock title="Product Description" icon="document-text-outline" content={product.description}>
                 <View className="mt-4 gap-2">
                    <View className="bg-emerald-50 px-4 py-2 rounded-xl border border-emerald-100 self-start">
                       <Text className="text-[10px] font-bold text-emerald-700">GST Rate: {product.gstPercent?.toFixed(2)}%</Text>
                    </View>
                    <View className="bg-rose-50 px-4 py-2 rounded-xl border border-rose-100 self-start">
                       <Text className="text-[10px] font-bold text-rose-700">Expiry: {product.expiryDate || "N/A"}</Text>
                    </View>
                 </View>
              </InfoBlock>
              <InfoBlock title="Ingredients" icon="flask-outline" content={product.composition || "Pharmacological data maintained by Lucent Biotech."} />
              <InfoBlock title="Key Uses" icon="medkit-outline" content={product.categoryDesc || "As directed by physician."} />
              <InfoBlock title="Safety Information" icon="shield-outline" content="Keep out of reach of children. Store in a cool dry place." />
           </View>

           {/* Similar Products */}
           {similarProducts.length > 0 && (
             <View className="mt-6 mb-12">
                <Text className="text-base font-black text-slate-900 mb-4 ml-1">Similar Products</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="pb-4">
                   {similarProducts.map((item) => (
                     <SimilarProductCard key={item._id} item={item} />
                   ))}
                </ScrollView>
             </View>
           )}
        </View>
        <View className="h-[120px]" />
      </ScrollView>

      {/* Fixed Footer Bar - Simplified and Clean */}
      <View 
        style={{ paddingBottom: insets.bottom + 16 }}
        className="absolute bottom-0 left-0 right-0 bg-white border-t border-slate-100 px-5 pt-4 shadow-2xl flex-row items-center justify-between"
      >
        <View className="flex-1 mr-3">
           <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Grand Total</Text>
           <Text className="text-xl font-black text-slate-900">₹{total.toFixed(2)}</Text>
        </View>

        <View className="flex-row gap-2 flex-[3]">
           <Pressable
             onPress={() => handleAddToCart(false)}
             disabled={(product.stockQuantity ?? 0) <= 0}
             className={`flex-1 h-14 rounded-2xl items-center flex-row justify-center gap-2 border-2 border-blue-600 ${(product.stockQuantity ?? 0) <= 0 ? 'border-slate-200' : 'bg-white'}`}
           >
              <Ionicons name="cart-outline" size={16} color={(product.stockQuantity ?? 0) <= 0 ? '#cbd5e1' : '#2563eb'} />
              <Text className={`font-black text-[10px] uppercase tracking-widest ${(product.stockQuantity ?? 0) <= 0 ? 'text-slate-300' : 'text-blue-600'}`}>Add to Cart</Text>
           </Pressable>

           <Pressable
             onPress={() => handleAddToCart(true)}
             disabled={(product.stockQuantity ?? 0) <= 0}
             className={`flex-1 h-14 rounded-2xl items-center flex-row justify-center gap-2 bg-blue-600 ${(product.stockQuantity ?? 0) <= 0 ? 'bg-slate-200 shadow-none' : 'shadow-lg shadow-blue-100'}`}
           >
              <Ionicons name="flash" size={16} color="#fff" />
              <Text className="text-white font-black text-[10px] uppercase tracking-widest">Buy Now</Text>
           </Pressable>
        </View>
      </View>
    </View>
  );
}
