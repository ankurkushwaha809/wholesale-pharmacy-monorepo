"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { 
  ChevronRight, 
  ChevronLeft, 
  Search, 
  Smartphone, 
  Download, 
  ShieldCheck, 
  Zap, 
  Star 
} from "lucide-react";
import { useAppContext } from "@/context/context";
import { KycBanner } from "@/components/KycBanner";
import { MedicineLoading } from "@/components/MedicineLoading";
import { ProductCard } from "@/components/ProductCard";
import { getProductSlug, getCategorySlug, getBrandSlug } from "@/utils/product";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showToast } from "@/utils/toast";
import Image from "next/image";

import {
  SkeletonSectionTitle,
  SkeletonCategoryRow,
  SkeletonBrandRow,
  SkeletonProductRow,
} from "@/components/Skeleton";

const FALLBACK_BANNERS = [];

// Convert MongoDB buffer objects to hex string IDs
const bufferToHexId = (bufferValue) => {
  if (!bufferValue) return "";
  if (typeof bufferValue === "string") return bufferValue;
  if (bufferValue.buffer && typeof bufferValue.buffer === "object") {
    const buf = bufferValue.buffer;
    const keys = Object.keys(buf)
      .map((k) => parseInt(k, 10))
      .sort((a, b) => a - b);
    return keys.map((k) => ("0" + buf[k].toString(16)).slice(-2)).join("");
  }
  return String(bufferValue);
};

// Normalize brand ID from any format
const normalizeBrandId = (id) => {
  if (!id) return "";
  if (typeof id === "string") return id.trim();
  if (typeof id === "object" && id._id) return normalizeBrandId(id._id);
  if (typeof id === "object" && id.buffer) return bufferToHexId(id);
  return bufferToHexId(id);
};

const dedupeBrands = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];

  for (const brand of list) {
    const idKey = normalizeBrandId(brand?._id);
    const nameKey = String(brand?.name || "")
      .trim()
      .toLowerCase();
    const logoKey = String(brand?.logo || "")
      .trim()
      .toLowerCase();
    const key = idKey || `${nameKey}|${logoKey}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(brand);
  }

  return result;
};

const HomePage = () => {
  const router = useRouter();
  const {
    getCategories,
    getImageUrl,
    getBrands,
    getMarketingBanners,
    getBrandImageUrl,
    getProducts,
    getProductImageUrl,
    addToCart,
    updateCartQty,
    cartItems,
    toggleWishlist,
    isInWishlist,
    token,
    user,
  } = useAppContext();

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [bannerSlides, setBannerSlides] = useState([]);
  const [bannerIndex, setBannerIndex] = useState(0);

  // Incremental loading states
  const [bannersLoading, setBannersLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [brandsLoading, setBrandsLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);

  // Pagination for All Products
  const [productPage, setProductPage] = useState(1);
  const [hasMoreProducts, setHasMoreProducts] = useState(true);

  const [searchText, setSearchText] = useState("");
  const [isBrandsHovered, setIsBrandsHovered] = useState(false);
  const loadMoreTriggerRef = useRef(null);
  const [isDownloadPage, setIsDownloadPage] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const checkHash = () => {
        if (window.location.hash === "#app") {
          setIsDownloadPage(true);
        }
      };

      checkHash();
      window.addEventListener("hashchange", checkHash);
      return () => window.removeEventListener("hashchange", checkHash);
    }
  }, []);

  if (!mounted) return null;

  if (isDownloadPage) {
    const playStoreUrl = "https://play.google.com/store/apps/details?id=com.digimese.kuremedi";
    const appStoreUrl = "https://apps.apple.com/app/kuremedi";

    return (
      <div className="min-h-screen bg-[#0f172a] text-white overflow-hidden relative selection:bg-blue-500/30">
        {/* Background Glows */}
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 pt-12 pb-24 relative z-10">
          {/* Header/Logo */}
          <div className="flex justify-center mb-16 animate-in fade-in slide-in-from-top-4 duration-1000">
            <div className="flex items-center gap-3 bg-white/5 backdrop-blur-xl border border-white/10 px-6 py-3 rounded-2xl shadow-2xl">
              <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
                <Smartphone className="w-6 h-6 text-white" />
              </div>
              <span className="text-2xl font-bold tracking-tight text-white/90">KureMedi <span className="text-blue-500">Lucent</span></span>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-16 items-center">
            {/* Left Column: Content */}
            <div className="space-y-10 animate-in fade-in slide-in-from-left-8 duration-1000">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold uppercase tracking-wider">
                  <Star className="w-3 h-3 fill-current" />
                  Trusted by 5000+ Retailers
                </div>
                <h1 className="text-5xl md:text-7xl font-extrabold leading-[1.1] tracking-tight">
                  India's Most <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">Reliable</span> <br />
                  B2B Pharma App
                </h1>
                <p className="text-xl text-slate-400 max-w-xl leading-relaxed">
                  Empowering retailers and MRs with a seamless digital platform. Manage inventory, track orders, and grow your business with KureMedi.
                </p>
              </div>

              {/* Download Buttons Card */}
              <div className="bg-white/5 backdrop-blur-2xl border border-white/10 p-8 rounded-[32px] shadow-2xl relative group">
                <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 to-transparent rounded-[32px] opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                <h3 className="text-xl font-bold mb-8 flex items-center gap-2">
                  <Download className="w-5 h-5 text-blue-500" />
                  Get started for free
                </h3>

                <div className="flex flex-col sm:flex-row gap-5 relative z-10">
                  {/* Play Store */}
                  <a 
                    href={playStoreUrl}
                    className="flex-1 flex items-center gap-4 bg-slate-900 border border-white/10 hover:border-blue-500/50 hover:bg-slate-800 transition-all duration-300 p-4 rounded-2xl group/btn"
                  >
                    <div className="w-12 h-12 flex items-center justify-center">
                      <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white">
                        <path d="M3,20.5V3.5C3,2.91 3.34,2.39 3.84,2.15L13.69,12L3.84,21.85C3.34,21.61 3,21.09 3,20.5M16.81,15.12L18.66,16.19C20.44,17.21 20.44,18.79 18.66,19.81L5.25,22.56L14.4,12.71L16.81,15.12M14.4,11.29L5.25,1.44L18.66,4.19C20.44,5.21 20.44,6.79 18.66,7.81L16.81,8.88L14.4,11.29M14.4,12L15.12,12.71L16.81,11.29L14.4,12Z" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Get it on</div>
                      <div className="text-lg font-bold">Google Play</div>
                    </div>
                  </a>

                  {/* App Store */}
                  <a 
                    href={appStoreUrl}
                    className="flex-1 flex items-center gap-4 bg-slate-900 border border-white/10 hover:border-blue-500/50 hover:bg-slate-800 transition-all duration-300 p-4 rounded-2xl group/btn"
                  >
                    <div className="w-12 h-12 flex items-center justify-center">
                      <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white">
                        <path d="M18.71,19.5C17.88,20.74 17,21.95 15.66,21.97C14.32,22 13.89,21.18 12.37,21.18C10.84,21.18 10.37,21.95 9.1,22C7.79,22.05 6.8,20.68 5.96,19.47C4.25,17 2.94,12.45 4.7,9.39C5.57,7.87 7.13,6.91 8.82,6.88C10.1,6.86 11.32,7.75 12.11,7.75C12.89,7.75 14.37,6.68 15.92,6.84C16.57,6.87 18.39,7.1 19.56,8.82C19.47,8.88 17.39,10.1 17.41,12.63C17.44,15.65 20.06,16.66 20.09,16.67C20.06,16.74 19.67,18.11 18.71,19.5M13,3.5C13.73,2.67 14.94,2.04 15.94,2C16.07,3.17 15.6,4.35 14.9,5.19C14.21,6.04 13.07,6.7 11.95,6.61C11.8,5.46 12.36,4.26 13,3.5Z" />
                      </svg>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Download on the</div>
                      <div className="text-lg font-bold">App Store</div>
                    </div>
                  </a>
                </div>
              </div>

              {/* Features list */}
              <div className="grid grid-cols-2 gap-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                    <ShieldCheck className="w-5 h-5 text-blue-400" />
                  </div>
                  <span className="text-sm font-semibold text-slate-300">Secure Payments</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20">
                    <Zap className="w-5 h-5 text-indigo-400" />
                  </div>
                  <span className="text-sm font-semibold text-slate-300">Instant Updates</span>
                </div>
              </div>
            </div>

            {/* Right Column: App Mockup */}
            <div className="relative flex justify-center lg:justify-end">
              {/* Phone Mockup Frame */}
              <div className="relative w-64 h-[520px] bg-slate-900 rounded-[40px] border-[6px] border-slate-800 shadow-2xl shadow-blue-500/20 overflow-hidden transform rotate-2 hover:rotate-0 transition-transform duration-700">
                {/* Screen Content Simulation */}
                <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-blue-600 to-indigo-700 p-6 flex flex-col gap-4">
                  <div className="w-full h-32 bg-white/10 rounded-2xl blur-[1px]" />
                  <div className="w-[80%] h-4 bg-white/20 rounded-full" />
                  <div className="w-full h-4 bg-white/10 rounded-full" />
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <div className="aspect-square bg-white/10 rounded-xl" />
                    <div className="aspect-square bg-white/10 rounded-xl" />
                    <div className="aspect-square bg-white/10 rounded-xl" />
                    <div className="aspect-square bg-white/10 rounded-xl" />
                  </div>
                </div>
                {/* Notch */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-28 h-6 bg-slate-800 rounded-b-2xl z-50" />
              </div>

              {/* Decorative elements */}
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-blue-500/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl" />
            </div>
          </div>

          {/* Footer info */}
          <div className="mt-24 pt-12 border-t border-white/5 text-center">
            <p className="text-slate-500 text-sm font-medium">
              &copy; {new Date().getFullYear()} KureMedi Lucent Bio. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Fetch Data Incrementally
  const bestSelling = useMemo(() => {
    return [...(products || [])].sort((a, b) => {
      const dA = a.discountPercent ?? 0;
      const dB = b.discountPercent ?? 0;
      if (dB !== dA) return dB - dA;
      return (
        (b.sellingPrice ?? b.price ?? 0) - (a.sellingPrice ?? a.price ?? 0)
      );
    });
  }, [products]);

  const newArrivals = useMemo(() => {
    return [...(products || [])].sort((a, b) => {
      const tA = new Date(a.createdAt ?? 0).getTime();
      const tB = new Date(b.createdAt ?? 0).getTime();
      return tB - tA;
    });
  }, [products]);

  const healthEssentials = useMemo(() => {
    return [...(products || [])].sort((a, b) => {
      const stockA = a.stockQuantity ?? 0;
      const stockB = b.stockQuantity ?? 0;
      if (stockA !== stockB) return stockB - stockA;
      return ((a.productName || a.name) ?? "").localeCompare(
        (b.productName || b.name) ?? "",
      );
    });
  }, [products]);

  const searchMatches = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return [];

    return [...(products || [])]
      .filter((product) => {
        const productName = (
          product.productName ||
          product.name ||
          ""
        ).toLowerCase();
        return productName.includes(query);
      })
      .slice(0, 6);
  }, [products, searchText]);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    if (searchMatches.length > 0) {
      router.push(`/products/${getProductSlug(searchMatches[0])}`);
    }
  };

  const brandLoop = useMemo(() => {
    if (!Array.isArray(brands) || brands.length === 0) return [];
    if (brands.length <= 3) return brands;
    return [...brands, ...brands];
  }, [brands]);

  const shouldAnimateBrands = brandLoop.length > brands.length;

  const goToPrevBanner = () => {
    if (!bannerSlides.length) return;
    setBannerIndex((prev) => (prev === 0 ? bannerSlides.length - 1 : prev - 1));
  };

  const goToNextBanner = () => {
    if (!bannerSlides.length) return;
    setBannerIndex((prev) => (prev + 1) % bannerSlides.length);
  };

  // Auto-slide Hero Banner
  useEffect(() => {
    if (!bannerSlides.length) return;
    const t = setInterval(() => {
      setBannerIndex((i) => (i + 1) % bannerSlides.length);
    }, 4000);
    return () => clearInterval(t);
  }, [bannerSlides.length]);

  useEffect(() => {
    if (!bannerSlides.length) return;
    setBannerIndex((prev) => (prev >= bannerSlides.length ? 0 : prev));
  }, [bannerSlides.length]);

  // Fetch Data Incrementally
  useEffect(() => {
    // 1. Banners
    getMarketingBanners()
      .then((bannerRes) => {
        const activeBanners = Array.isArray(bannerRes?.data)
          ? bannerRes.data
              .map((b) => {
                const image = getImageUrl(b?.image);
                if (!image) return null;
                return {
                  image,
                  redirectUrl: String(b?.redirectUrl || "").trim(),
                  ctaText:
                    String(b?.ctaText || "Shop now").trim() || "Shop now",
                  title: String(b?.title || "").trim(),
                  subtitle: String(b?.subtitle || "").trim(),
                  textColor:
                    String(b?.textColor || "#ffffff").trim() || "#ffffff",
                  subtitleColor:
                    String(b?.subtitleColor || "#dbeafe").trim() || "#dbeafe",
                  buttonColor:
                    String(b?.buttonColor || "#ff7d5d").trim() || "#ff7d5d",
                };
              })
              .filter(Boolean)
          : [];
        setBannerSlides(activeBanners);
        setBannersLoading(false);
      })
      .catch(() => setBannersLoading(false));

    // 2. Categories
    getCategories()
      .then((catRes) => {
        const list = Array.isArray(catRes?.data)
          ? catRes.data
          : Array.isArray(catRes)
            ? catRes
            : [];
        setCategories(list);
        setCategoriesLoading(false);
      })
      .catch(() => setCategoriesLoading(false));

    // 3. Brands
    getBrands()
      .then((brandRes) => {
        const list = Array.isArray(brandRes?.data)
          ? brandRes.data
          : Array.isArray(brandRes)
            ? brandRes
            : [];
        setBrands(dedupeBrands(list));
        setBrandsLoading(false);
      })
      .catch(() => setBrandsLoading(false));

    // 4. Initial Products
    getProducts({ limit: 12 })
      .then((prodRes) => {
        const list = Array.isArray(prodRes?.products)
          ? prodRes.products
          : Array.isArray(prodRes?.data)
            ? prodRes.data
            : Array.isArray(prodRes)
              ? prodRes
              : [];
        setProducts(list);
        setProductsLoading(false);
        if (list.length < 12) setHasMoreProducts(false);
      })
      .catch(() => setProductsLoading(false));
  }, [getCategories, getBrands, getProducts, getMarketingBanners, getImageUrl]);

  const loadMoreProducts = useCallback(async () => {
    if (productsLoading || !hasMoreProducts) return;
    setProductsLoading(true);
    const nextPage = productPage + 1;
    try {
      const res = await getProducts({ limit: 12, skip: (nextPage - 1) * 12 });
      const list = Array.isArray(res?.products)
        ? res.products
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : [];
      if (list.length === 0) {
        setHasMoreProducts(false);
      } else {
        setProducts((prev) => [...prev, ...list]);
        setProductPage(nextPage);
        if (list.length < 12) setHasMoreProducts(false);
      }
    } catch (err) {
      console.error("Failed to load more products", err);
    } finally {
      setProductsLoading(false);
    }
  }, [getProducts, hasMoreProducts, productPage, productsLoading]);

  useEffect(() => {
    const target = loadMoreTriggerRef.current;
    if (!target || !hasMoreProducts) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting && !productsLoading) {
          loadMoreProducts();
        }
      },
      {
        root: null,
        rootMargin: "700px 0px",
        threshold: 0.1,
      },
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [hasMoreProducts, loadMoreProducts, productsLoading]);

  const getHeadingLines = (rawTitle) => {
    const title = String(rawTitle || "").trim();
    if (!title) return [];

    if (title.includes("\n")) {
      return title
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 3);
    }

    const words = title.split(/\s+/).filter(Boolean);
    if (words.length <= 2) return [title];
    if (words.length === 3) return [words.slice(0, 2).join(" "), words[2]];
    if (words.length <= 6) {
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
    }

    const first = words.slice(0, 3).join(" ");
    const second = words.slice(3, 6).join(" ");
    const third = words.slice(6).join(" ");
    return [first, second, third].filter(Boolean);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      {/* 2. HERO BANNER */}
      {bannersLoading ? (
        <section className="relative w-screen overflow-hidden left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] h-[40vh] md:h-[48vh] skeleton-shimmer" />
      ) : bannerSlides.length > 0 ? (
        <section className="group relative w-screen overflow-hidden border-x border-b border-cyan-100/70 shadow-[0_14px_36px_rgba(7,59,118,0.18)] left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]">
          <div className="relative h-[40vh] min-h-64 md:h-[48vh] md:min-h-96">
            {bannerSlides.map((slide, i) => {
              const isActiveSlide = bannerIndex === i;
              const targetUrl = slide?.redirectUrl || "/products";
              return (
                <div
                  key={`banner-slide-${i}`}
                  className={`absolute inset-0 transition-opacity duration-1000 ${isActiveSlide ? "opacity-100 z-10" : "opacity-0 z-0"}`}
                >
                  <Image
                    src={slide.image}
                    alt={`Banner ${i + 1}`}
                    fill
                    unoptimized
                    priority={i === 0}
                    sizes="(max-width: 768px) 100vw, 1200px"
                    className="h-full w-full object-cover"
                  />

                  <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,rgba(4,24,55,0.75)_0%,rgba(7,52,94,0.36)_40%,rgba(10,139,162,0.09)_72%,rgba(10,139,162,0.02)_100%)]" />

                  {slide.title || slide.subtitle || slide.ctaText ? (
                    <div
                      className="pointer-events-none absolute z-20"
                      style={{ top: "12%", left: "8%", width: "44%" }}
                    >
                      <div className="w-full max-w-[88vw] md:max-w-none">
                        {slide.title ? (
                          <p
                            className="max-w-full whitespace-nowrap text-[18px] font-black uppercase leading-[1.02] tracking-tight md:text-[54px]"
                            style={{
                              color: slide.textColor || "#ffffff",
                              textShadow: "0 3px 14px rgba(0,0,0,0.34)",
                            }}
                          >
                            {getHeadingLines(slide.title).map((line, idx) => (
                              <span
                                key={`banner-line-${i}-${idx}`}
                                className="block"
                              >
                                {line}
                              </span>
                            ))}
                          </p>
                        ) : null}

                        {slide.subtitle ? (
                          <p
                            className="mt-3 max-w-[92%] text-[12px] font-semibold leading-relaxed md:text-[16px]"
                            style={{
                              color: slide.subtitleColor || "#dbeafe",
                              textShadow: "0 3px 12px rgba(0,0,0,0.5)",
                            }}
                          >
                            {slide.subtitle}
                          </p>
                        ) : null}

                        {slide.ctaText ? (
                          <Link
                            href={targetUrl}
                            className="pointer-events-auto mt-3 inline-flex min-w-34 items-center justify-center rounded-lg px-4 py-1.5 text-[8px] font-extrabold uppercase tracking-[0.09em] text-white md:mt-4 md:min-w-44 md:px-5 md:py-2 md:text-[10px]"
                            style={{
                              backgroundColor: slide.buttonColor || "#ff7d5d",
                            }}
                            aria-label={`Open banner ${i + 1}`}
                          >
                            {slide.ctaText}
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {bannerSlides.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={goToPrevBanner}
                  aria-label="Previous banner"
                  className="absolute left-3 top-1/2 z-30 -translate-y-1/2 rounded-full border border-white/30 bg-slate-900/30 p-2 text-white backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-white hover:text-slate-800 md:left-5 md:p-2.5 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:focus-visible:pointer-events-auto md:focus-visible:opacity-100"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={goToNextBanner}
                  aria-label="Next banner"
                  className="absolute right-3 top-1/2 z-30 -translate-y-1/2 rounded-full border border-white/30 bg-slate-900/30 p-2 text-white backdrop-blur-md transition-all duration-200 hover:scale-105 hover:bg-white hover:text-slate-800 md:right-5 md:p-2.5 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-100 md:focus-visible:pointer-events-auto md:focus-visible:opacity-100"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            ) : null}
          </div>

          {bannerSlides.length > 1 ? (
            <div className="absolute bottom-2.5 left-0 right-0 z-40 flex justify-center gap-1.5">
              {bannerSlides.map((_, i) => (
                <button
                  key={`banner-dot-${i}`}
                  onClick={() => setBannerIndex(i)}
                  aria-label={`Go to banner ${i + 1}`}
                  className={`rounded-full border border-white/50 transition-all ${bannerIndex === i ? "h-1.5 w-7 bg-white" : "h-1.5 w-1.5 bg-white/70 hover:bg-white"}`}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 space-y-6 md:space-y-8">
        {/* --- 1. SEARCH HERO (Overlapping) --- */}
        <div className="relative z-30 -mt-6 md:-mt-10 flex justify-center w-full">
          <div className="w-full max-w-4xl relative">
            <form
              onSubmit={handleQuickSearch}
              className="flex items-center gap-2 md:gap-3 rounded-full bg-white p-1 md:p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.06)] border border-slate-200 focus-within:shadow-[0_12px_32px_rgba(37,99,235,0.12)] focus-within:border-blue-300 transition-all duration-300 group"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3 px-4 md:px-5">
                <Search className="h-5 w-5 shrink-0 text-slate-400 group-focus-within:text-blue-600 transition-colors duration-300" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  type="text"
                  placeholder="Search for medicines, health products, brands..."
                  className="h-10 w-full border-none bg-transparent text-sm md:text-base text-slate-800 outline-none placeholder:text-slate-400 font-medium"
                />
              </div>

              <button
                type="submit"
                className="flex items-center justify-center rounded-full bg-blue-600 px-6 py-2 md:px-8 md:py-2.5 text-sm md:text-base font-bold text-white shadow-sm transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
                disabled={!searchText.trim()}
              >
                Search
              </button>
            </form>

            {searchText.trim() ? (
              <div className="absolute top-full left-0 right-0 mt-3 rounded-2xl border border-slate-100 bg-white/95 backdrop-blur-xl p-4 md:p-6 shadow-[0_20px_40px_rgba(0,0,0,0.1)] z-30 text-left">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-blue-600">
                    Related products
                  </p>
                  <span className="text-xs font-medium text-slate-400">
                    {searchMatches.length} result
                    {searchMatches.length === 1 ? "" : "s"}
                  </span>
                </div>
                {searchMatches.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {searchMatches.map((product, idx) => (
                      <button
                        key={`search-match-${idx}`}
                        type="button"
                        onClick={() =>
                          router.push(`/products/${getProductSlug(product)}`)
                        }
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-left transition-all hover:border-blue-200 hover:bg-blue-50"
                      >
                        <span className="min-w-0 truncate text-sm font-semibold text-slate-800">
                          {product.productName || product.name}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No related products found.
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <KycBanner kyc={user?.kyc} />

        {/* --- 2. CATEGORIES --- */}
        <section className="pt-2">
          <div className="flex justify-between items-center mb-6 px-1">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Shop by Category
            </h2>
            <Link
              href="/categories"
              className="text-blue-700 hover:text-blue-800 text-sm font-semibold flex items-center gap-1 transition-all"
            >
              View All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          {categoriesLoading ? (
            <SkeletonCategoryRow count={8} />
          ) : (
            <div className="grid grid-cols-4 md:grid-cols-8 gap-y-6 gap-x-4">
              {categories.map((cat, idx) => (
                <Link
                  key={`category-card-${idx}`}
                  href={`/categories/${getCategorySlug(cat)}`}
                  className="group flex flex-col items-center text-center"
                >
                  <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-white flex items-center justify-center overflow-hidden mb-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-slate-100 group-hover:shadow-[0_8px_16px_rgba(37,99,235,0.12)] group-hover:border-blue-200 group-hover:-translate-y-1 transition-all duration-300">
                    <img
                      src={getImageUrl(cat?.image)}
                      alt={cat?.name}
                      className="h-10 w-10 md:h-12 md:w-12 object-contain"
                    />
                  </div>
                  <h3 className="text-[11px] md:text-xs font-bold text-slate-700 transition-colors group-hover:text-blue-700 line-clamp-2 px-1">
                    {cat.name}
                  </h3>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* --- 3. TOP BRANDS --- */}
        <section className="pt-4">
          <div className="flex justify-between items-center mb-6 px-1">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Featured Brands
            </h2>
            <Link
              href="/brands"
              className="text-blue-700 hover:text-blue-800 text-sm font-semibold flex items-center gap-1 transition-all"
            >
              View All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {brandsLoading ? (
            <SkeletonBrandRow count={4} />
          ) : (
            <div
              className="overflow-x-auto no-scrollbar pb-2"
              onMouseEnter={() => setIsBrandsHovered(true)}
              onMouseLeave={() => setIsBrandsHovered(false)}
            >
              <div
                className={`flex w-max gap-4 py-1 ${shouldAnimateBrands ? "marquee-track" : ""}`}
                style={{
                  animationPlayState: isBrandsHovered ? "paused" : "running",
                }}
              >
                {brandLoop.map((brand, index) => (
                  <Link
                    key={`brand-card-${index}`}
                    href={`/brands/${getBrandSlug(brand)}`}
                    className="group flex min-w-44 shrink-0 items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-[0_2px_8px_rgba(0,0,0,0.02)] transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_8px_16px_rgba(37,99,235,0.06)] md:min-w-52"
                  >
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-100 group-hover:bg-blue-50 group-hover:ring-blue-100 transition-colors">
                      <img
                        src={getBrandImageUrl(brand?.logo)}
                        alt={brand?.name}
                        className="h-7 w-7 object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-slate-800 group-hover:text-blue-700 transition-colors">
                        {brand.name}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        Trusted Partner
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 5. PRODUCT SECTIONS */}
        {productsLoading && products.length === 0 ? (
          <div className="space-y-8">
            {[1, 2].map((i) => (
              <div key={i} className="space-y-4">
                <div className="h-8 w-48 skeleton-shimmer rounded ml-1" />
                <SkeletonProductRow count={5} />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <section className="py-10 flex flex-col items-center rounded-3xl border border-cyan-100/80 bg-white/72">
            <div className="w-24 h-24 rounded-full bg-gray-100 flex items-center justify-center text-gray-400">
              <svg
                className="w-12 h-12"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
                />
              </svg>
            </div>
            <p className="mt-4 text-base font-semibold text-gray-500">
              No products found
            </p>
          </section>
        ) : (
          <>
            <ProductCarousel
              title="Best selling medicine"
              products={bestSelling.slice(0, 10)}
              getProductImageUrl={getProductImageUrl}
              addToCart={addToCart}
              updateCartQty={updateCartQty}
              cartItems={cartItems}
              toggleWishlist={toggleWishlist}
              isInWishlist={isInWishlist}
              token={token}
              user={user}
            />
            <ProductCarousel
              title="New added medicine"
              products={newArrivals.slice(0, 10)}
              getProductImageUrl={getProductImageUrl}
              addToCart={addToCart}
              updateCartQty={updateCartQty}
              cartItems={cartItems}
              toggleWishlist={toggleWishlist}
              isInWishlist={isInWishlist}
              token={token}
              user={user}
            />

            {/* All Products Section */}
            <section className="pt-8 border-t border-slate-100">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    All Products
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    Explore our complete pharmacy catalog
                  </p>
                </div>
                <Link
                  href="/products"
                  className="text-blue-700 bg-blue-50 px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-1 hover:bg-blue-100 transition-all"
                >
                  View Page <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                {products.map((product, idx) => {
                  const wished = isInWishlist?.(product._id);
                  const cartItem = cartItems.find(
                    (item) => item._id === product._id,
                  );
                  const img = product?.productImages?.[0] || product?.image;
                  const discountPercent = product.discountPercent || 0;

                  const handleAdd = async () => {
                    if (!token) return (window.location.href = "/login");
                    if (user?.kyc !== "APPROVED") {
                      return showToast(
                        "Complete KYC to add to cart.",
                        "info",
                        "KYC Required",
                      );
                    }
                    try {
                      await addToCart(product._id, product.minOrderQty || 1);
                      showToast("Added to cart");
                    } catch (err) {
                      showToast(
                        err?.message || "Could not add to cart.",
                        "error",
                      );
                    }
                  };

                  return (
                    <ProductCard
                      key={`all-products-${idx}`}
                      product={product}
                      cartItem={cartItem}
                      wished={wished}
                      onAdd={handleAdd}
                      onUpdateQty={updateCartQty}
                      onToggleWishlist={() =>
                        toggleWishlist?.({
                          _id: product._id,
                          name: product.productName,
                          price: product.sellingPrice,
                          image: getProductImageUrl(img),
                          unit: product.packSize || "1 unit",
                        })
                      }
                      imageUrl={getProductImageUrl(img)}
                      showBadge={discountPercent > 0}
                      badgeText={
                        discountPercent > 0 ? `${discountPercent}% OFF` : ""
                      }
                    />
                  );
                })}
              </div>

              {hasMoreProducts && (
                <div
                  ref={loadMoreTriggerRef}
                  className="mt-12 flex justify-center py-4"
                >
                  {productsLoading ? (
                    <MedicineLoading
                      message="Loading more medicine..."
                      className="py-6"
                    />
                  ) : (
                    <div className="h-10" aria-hidden="true" />
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};

// --- REUSABLE PRODUCT CAROUSEL WITH ARROWS ---
const ProductCarousel = ({
  title,
  products,
  getProductImageUrl,
  addToCart,
  updateCartQty,
  cartItems,
  toggleWishlist,
  isInWishlist,
  token,
  user,
}) => {
  const scrollRef = useRef(null);

  const scroll = (direction) => {
    if (scrollRef.current) {
      const { scrollLeft, clientWidth } = scrollRef.current;
      const moveBy = clientWidth * 0.75;
      scrollRef.current.scrollTo({
        left: direction === "left" ? scrollLeft - moveBy : scrollLeft + moveBy,
        behavior: "smooth",
      });
    }
  };

  const handleAdd = async (product) => {
    if (!token) return (window.location.href = "/login");
    if (user?.kyc !== "APPROVED") {
      return showToast("Complete KYC to add to cart.", "info", "KYC Required");
    }
    try {
      await addToCart(product._id, product.minOrderQty || 1);
      showToast("Added to cart");
    } catch (err) {
      showToast(err?.message || "Could not add to cart.", "error");
    }
  };

  return (
    <section className="relative group rounded-3xl bg-white border border-black/3 p-4 pb-8 shadow-sm md:p-6 md:pb-8">
      <div className="flex justify-between items-center mb-6 px-1">
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      </div>

      {/* Navigation Arrows (Clean Blue) */}
      <div className="absolute top-[46%] -translate-y-1/2 left-0 right-0 flex justify-between px-2 z-30 pointer-events-none">
        <button
          onClick={() => scroll("left")}
          className="p-2.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg border border-slate-200 text-blue-600 pointer-events-auto opacity-0 group-hover:opacity-100 transition-all hover:bg-blue-600 hover:text-white hover:scale-110"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => scroll("right")}
          className="p-2.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg border border-slate-200 text-blue-600 pointer-events-auto opacity-0 group-hover:opacity-100 transition-all hover:bg-blue-600 hover:text-white hover:scale-110"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-4 no-scrollbar scroll-smooth"
      >
        {products.map((product, idx) => {
          const wished = isInWishlist?.(product._id);
          const cartItem = cartItems.find((item) => item._id === product._id);
          const img = product?.productImages?.[0] || product?.image;
          const outOfStock = (product.stockQuantity ?? 1) <= 0;

          return (
            <div
              key={`carousel-product-${idx}`}
              className="min-w-48 md:min-w-64 shrink-0"
            >
              <ProductCard
                product={product}
                cartItem={cartItem}
                wished={wished}
                onAdd={() => handleAdd(product)}
                onUpdateQty={updateCartQty}
                onToggleWishlist={() =>
                  toggleWishlist?.({
                    _id: product._id,
                    name: product.productName,
                    price: product.sellingPrice,
                    image: getProductImageUrl(img),
                    unit: product.packSize || "1 unit",
                  })
                }
                imageUrl={getProductImageUrl(img)}
                showBadge={(product.discountPercent ?? 0) > 0}
                badgeText={
                  (product.discountPercent ?? 0) > 0
                    ? `${product.discountPercent}% OFF`
                    : ""
                }
              />
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default HomePage;
