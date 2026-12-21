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

const CATEGORY_COLORS = [
  { bg: "bg-red-50", text: "text-red-600" },
  { bg: "bg-blue-50", text: "text-blue-600" },
  { bg: "bg-green-50", text: "text-green-600" },
  { bg: "bg-orange-50", text: "text-orange-600" },
  { bg: "bg-purple-50", text: "text-purple-600" },
  { bg: "bg-pink-50", text: "text-pink-600" },
  { bg: "bg-cyan-50", text: "text-cyan-600" },
  { bg: "bg-yellow-50", text: "text-yellow-600" },
];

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
  const [bestSellingProducts, setBestSellingProducts] = useState([]);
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
  const [selectedCategory, setSelectedCategory] = useState(null);
  const loadMoreTriggerRef = useRef(null);
  const productsSectionRef = useRef(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const checkHash = () => {
        if (window.location.hash === "#app") {
          window.location.href = "https://play.google.com/store/apps/details?id=com.digimese.kuremedi";
        }
      };

      checkHash();
      window.addEventListener("hashchange", checkHash);
      return () => window.removeEventListener("hashchange", checkHash);
    }
  }, []);

  // Fetch Data Incrementally
  const bestSelling = useMemo(() => {
    return bestSellingProducts;
  }, [bestSellingProducts]);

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
  }, [getCategories, getBrands, getMarketingBanners, getImageUrl]);

  // 4. Initial & Filtered Products
  useEffect(() => {
    setProductsLoading(true);
    setProductPage(1);
    setHasMoreProducts(true);

    const params = { limit: 12 };
    if (selectedCategory) {
      params.categoryId = normalizeBrandId(selectedCategory._id);
    }

    getProducts(params)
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

    // 5. Best Selling Products
    getProducts({ limit: 10, sort: "bestseller" })
      .then((res) => {
        const list = Array.isArray(res?.products) ? res.products : Array.isArray(res) ? res : [];
        setBestSellingProducts(list);
      })
      .catch((err) => console.error("Best selling fetch failed", err));
  }, [getProducts, selectedCategory]);

  const loadMoreProducts = useCallback(async () => {
    if (productsLoading || !hasMoreProducts) return;
    setProductsLoading(true);
    const nextPage = productPage + 1;
    try {
      const params = { limit: 12, skip: (nextPage - 1) * 12 };
      if (selectedCategory) {
        params.categoryId = selectedCategory._id;
      }
      const res = await getProducts(params);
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
  }, [getProducts, hasMoreProducts, productPage, productsLoading, selectedCategory]);

  const handleCategoryClick = (cat) => {
    setSelectedCategory(cat);
  };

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
        <section className="relative w-screen overflow-hidden left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] h-[28vh] md:h-[48vh] skeleton-shimmer" />
      ) : bannerSlides.length > 0 ? (
        <section className="group relative w-screen overflow-hidden border-x border-b border-cyan-100/70 shadow-[0_14px_36px_rgba(7,59,118,0.18)] left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]">
          <div className="relative h-[28vh] min-h-48 md:h-[48vh] md:min-h-96">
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
                    className="h-full w-full object-cover object-right md:object-center"
                  />

                  <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,rgba(4,24,55,0.75)_0%,rgba(7,52,94,0.36)_40%,rgba(10,139,162,0.09)_72%,rgba(10,139,162,0.02)_100%)]" />

                  {slide.title || slide.subtitle || slide.ctaText ? (
                    <div
                      className="pointer-events-none absolute z-20 flex flex-col justify-center px-6 md:px-0"
                      style={{ top: "0", left: "0", width: "100%", height: "100%" }}
                    >
                      <div className="w-full max-w-[48%] md:max-w-[45%] md:ml-[8%]">
                        {slide.title ? (
                          <h1
                            className="max-w-full text-[20px] font-black uppercase leading-[1.15] tracking-tight md:text-[54px] md:leading-[1.02]"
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
                          </h1>
                        ) : null}

                        {slide.subtitle ? (
                          <p
                            className="mt-2 max-w-[95%] text-[11px] font-semibold leading-snug md:mt-3 md:max-w-[92%] md:text-[16px] md:leading-relaxed"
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
                            className="pointer-events-auto mt-4 inline-flex min-w-28 items-center justify-center rounded-full px-4 py-2 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-lg transition-transform hover:scale-105 active:scale-95 md:mt-6 md:min-w-44 md:px-5 md:py-2.5 md:text-[11px]"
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
        <div className="relative z-30 mt-4 md:-mt-10 flex justify-center w-full">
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

        {/* --- 2. TOP BRANDS --- */}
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
                        src={
                          getBrandImageUrl(brand?.logo) ||
                          "https://placehold.co/80x80?text=Logo"
                        }
                        alt={brand?.name || "Brand"}
                        className="h-7 w-7 object-contain"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = "https://placehold.co/80x80?text=Logo";
                        }}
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

        {/* --- 3. CATEGORIES --- */}
        <section className="pt-2">
          <div className="flex justify-between items-center mb-6 px-1">
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Shop by Category
            </h2>
            {selectedCategory && (
              <button
                onClick={() => setSelectedCategory(null)}
                className="text-red-600 bg-red-50 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider hover:bg-red-100 transition-all"
              >
                Clear Filter
              </button>
            )}
          </div>
          {categoriesLoading ? (
            <SkeletonCategoryRow count={8} />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
              {categories.map((cat, idx) => {
                const color = CATEGORY_COLORS[idx % CATEGORY_COLORS.length];
                const isActive = selectedCategory?._id === cat._id;
                return (
                  <button
                    key={`category-card-${idx}`}
                    onClick={() => handleCategoryClick(cat)}
                    className={`group flex flex-col items-center p-4 rounded-2xl border transition-all duration-300 hover:shadow-md ${isActive ? "border-blue-500 bg-white ring-2 ring-blue-100 shadow-md scale-105" : `border-transparent ${color.bg} hover:border-slate-200 hover:bg-white`}`}
                  >
                    <div className="w-12 h-12 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                      <img
                        src={getImageUrl(cat?.image)}
                        alt={cat?.name}
                        className="h-10 w-10 object-contain"
                      />
                    </div>
                    <h3 className={`text-[11px] font-bold text-center ${isActive ? "text-blue-700" : color.text} line-clamp-2 px-1`}>
                      {cat.name}
                    </h3>
                  </button>
                );
              })}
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
            {!selectedCategory && (
              <>
                <ProductCarousel
                  title="Best selling medicine"
                  products={bestSellingProducts.slice(0, 10)}
                  getProductImageUrl={getProductImageUrl}
                  addToCart={addToCart}
                  updateCartQty={updateCartQty}
                  cartItems={cartItems}
                  toggleWishlist={toggleWishlist}
                  isInWishlist={isInWishlist}
                  token={token}
                  user={user}
                  showRanking={true}
                />
                <ProductCarousel
                  title="New added medicine"
                  products={products.slice(0, 10)}
                  getProductImageUrl={getProductImageUrl}
                  addToCart={addToCart}
                  updateCartQty={updateCartQty}
                  cartItems={cartItems}
                  toggleWishlist={toggleWishlist}
                  isInWishlist={isInWishlist}
                  token={token}
                  user={user}
                />
              </>
            )}

            {/* All Products Section */}
            <section ref={productsSectionRef} className="pt-8 border-t border-slate-100">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    {selectedCategory ? `${selectedCategory.name} Products` : "All Products"}
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    {selectedCategory ? `Browsing items in ${selectedCategory.name}` : "Explore our complete pharmacy catalog"}
                  </p>
                </div>
                {selectedCategory ? (
                   <button
                    onClick={() => setSelectedCategory(null)}
                    className="text-blue-700 bg-blue-50 px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-2 hover:bg-blue-100 transition-all"
                  >
                    View All Products <Zap className="w-4 h-4 fill-blue-600" />
                  </button>
                ) : (
                  <Link
                    href="/products"
                    className="text-blue-700 bg-blue-50 px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-1 hover:bg-blue-100 transition-all"
                  >
                    View Page <ChevronRight className="w-4 h-4" />
                  </Link>
                )}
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
                      const msg = user?.kyc === "PENDING" 
                        ? "KYC Under Review - Please wait for approval."
                        : "Complete KYC to add to cart.";
                      const title = user?.kyc === "PENDING" ? "Under Review" : "KYC Required";
                      return showToast(msg, "info", title);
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

            {/* --- 6. WHY CHOOSE US (Trust Section) --- */}
            <section className="pt-12 pb-6 border-t border-slate-100">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {[
                  { icon: <ShieldCheck className="w-6 h-6" />, title: "100% Genuine", desc: "Quality products directly from top brands" },
                  { icon: <Zap className="w-6 h-6" />, title: "Fast Delivery", desc: "Express shipping via Shiprocket" },
                  { icon: <Star className="w-6 h-6" />, title: "Best Prices", desc: "Get top quality at unbeatable local prices" },
                  { icon: <Smartphone className="w-6 h-6" />, title: "Secure Payments", desc: "Safe transactions via Razorpay" },
                ].map((item, idx) => (
                  <div key={`trust-${idx}`} className="flex flex-col items-center text-center p-4 rounded-2xl bg-white border border-slate-50 shadow-sm">
                    <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
                      {item.icon}
                    </div>
                    <h3 className="text-sm font-bold text-slate-800 mb-1">{item.title}</h3>
                    <p className="text-[10px] text-slate-500 leading-relaxed px-2">{item.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* --- 7. APP DOWNLOAD BANNER --- */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 p-8 md:p-12 text-white shadow-xl">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
              <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
                <div className="max-w-xl text-center md:text-left">
                  <h2 className="text-3xl md:text-4xl font-black mb-4 leading-tight">Order medicines from <br/><span className="text-blue-300">your phone.</span></h2>
                  <p className="text-blue-100 mb-8 text-sm md:text-base font-medium opacity-90">Download the KureMedi app for exclusive bulk offers, real-time tracking, and one-click refills.</p>
                  <div className="flex flex-wrap justify-center md:justify-start gap-4">
                    <Link href="https://play.google.com/store/apps/details?id=com.digimese.kuremedi" target="_blank" className="transition-transform hover:scale-105 active:scale-95">
                      <img 
                        src="https://upload.wikimedia.org/wikipedia/commons/7/78/Google_Play_Store_badge_EN.svg" 
                        alt="Get it on Google Play" 
                        className="h-12 w-auto"
                      />
                    </Link>
                    <div className="flex items-center gap-3 px-4 border-l border-white/20 ml-2">
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200">Coming Soon</p>
                        <p className="text-xs font-medium opacity-60">on Apple App Store</p>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="relative hidden lg:block">
                   <div className="w-64 h-64 bg-blue-500/20 rounded-full blur-2xl absolute inset-0" />
                   {/* Placeholder for Phone Mockup */}
                   <div className="w-56 h-[400px] bg-slate-800 border-4 border-slate-700 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
                      <div className="absolute top-0 left-0 right-0 h-6 bg-slate-900 flex justify-center items-end pb-1">
                        <div className="w-16 h-1 rounded-full bg-slate-800" />
                      </div>
                      <div className="p-4 pt-10 space-y-4">
                        <div className="h-3 w-2/3 bg-blue-500/30 rounded" />
                        <div className="h-32 w-full bg-slate-700 rounded-xl" />
                        <div className="space-y-2">
                          <div className="h-2 w-full bg-slate-700 rounded" />
                          <div className="h-2 w-5/6 bg-slate-700 rounded" />
                        </div>
                        <div className="h-8 w-full bg-blue-600 rounded-lg mt-8" />
                      </div>
                   </div>
                </div>
              </div>
            </section>

            {/* --- 8. WHOLESALE CONTENT SECTION (SEO Rich) --- */}
            <section className="pt-16 pb-12 px-4 md:px-0 border-t border-slate-100 mt-8">
              <div className="max-w-5xl mx-auto text-center space-y-8">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs font-bold uppercase tracking-widest">
                  <Star className="w-3.5 h-3.5 fill-blue-600" />
                  B2B Pharmaceutical Marketplace
                </div>
                <h2 className="text-3xl md:text-6xl font-black text-slate-900 leading-[1.1] tracking-tight">
                  India's Trusted <span className="text-blue-600">Wholesale Pharma</span> Supply Partner
                </h2>
                <p className="text-lg md:text-xl text-slate-600 font-medium leading-relaxed max-w-4xl mx-auto">
                  KureMedi is the ultimate destination for pharmacies and healthcare providers to <strong>bulk buy medicines</strong> online. We provide a seamless <strong>wholesale medicine supply chain</strong> with verified brands and factory-direct pricing.
                </p>
                
                <div className="grid md:grid-cols-3 gap-10 pt-10">
                  <div className="group space-y-4 p-6 rounded-3xl bg-white border border-slate-100 shadow-sm transition-all hover:shadow-xl hover:-translate-y-1">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                      <Zap className="w-7 h-7 fill-emerald-600" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Bulk Discounts</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Unlock massive savings with our <strong>wholesale medicine prices</strong>. Tier-based discounts for bulk procurement orders.</p>
                  </div>
                  
                  <div className="group space-y-4 p-6 rounded-3xl bg-white border border-slate-100 shadow-sm transition-all hover:shadow-xl hover:-translate-y-1">
                    <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                      <ShieldCheck className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Direct Procurement</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Source directly from <strong>top pharmaceutical brands</strong>. 100% authentic medicines for your retail pharmacy or clinic.</p>
                  </div>
                  
                  <div className="group space-y-4 p-6 rounded-3xl bg-white border border-slate-100 shadow-sm transition-all hover:shadow-xl hover:-translate-y-1">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                      <Download className="w-7 h-7" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800">Digital Supply Chain</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">Track your <strong>bulk medicine orders</strong> in real-time. Powered by advanced logistics for pan-India delivery.</p>
                  </div>
                </div>

                <div className="pt-10 flex flex-wrap justify-center gap-4">
                   <Link href="/products" className="px-8 py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg">
                      Explore Wholesale Catalog
                   </Link>
                   <Link href="/brands" className="px-8 py-4 bg-white text-slate-900 border border-slate-200 rounded-2xl font-bold hover:bg-slate-50 transition-all">
                      Shop by Brands
                   </Link>
                </div>
              </div>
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
  showRanking = false,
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
      const msg = user?.kyc === "PENDING" 
        ? "KYC Under Review - Please wait for approval."
        : "Complete KYC to add to cart.";
      const title = user?.kyc === "PENDING" ? "Under Review" : "KYC Required";
      return showToast(msg, "info", title);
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
                ranking={showRanking ? idx + 1 : null}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default HomePage;
