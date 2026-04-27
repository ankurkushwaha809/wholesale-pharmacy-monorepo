"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Heart,
  ChevronRight,
  ChevronLeft,
  Plus,
  Minus,
  Search,
  FlaskConical,
  Stethoscope,
  Pill,
  ShieldPlus,
  BookOpenText,
  BadgePercent,
} from "lucide-react";
import { useAppContext } from "@/context/context";
import { KycBanner } from "@/components/KycBanner";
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
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [isBrandsHovered, setIsBrandsHovered] = useState(false);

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

  const getProductDetailPath = (product) => {
    const productId = String(product?._id || product?.id || "").trim();
    if (productId) return `/products/${productId}`;
    return `/products/${getProductSlug(product)}`;
  };

  const navigateToProduct = (product) => {
    const path = getProductDetailPath(product);
    if (typeof window !== "undefined") {
      window.location.assign(path);
      return;
    }
    router.push(path);
  };

  const brandLoop = useMemo(() => {
    if (!Array.isArray(brands) || brands.length === 0) return [];
    if (brands.length <= 3) return brands;
    return [...brands, ...brands];
  }, [brands]);

  const shouldAnimateBrands = brandLoop.length > brands.length;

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

  // Fetch Data
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [catRes, brandRes, prodRes, bannerRes] = await Promise.all([
          getCategories(),
          getBrands(),
          getProducts({ limit: 48 }),
          getMarketingBanners(),
        ]);
        const categoriesList = Array.isArray(catRes?.data)
          ? catRes.data
          : Array.isArray(catRes)
            ? catRes
            : [];
        const brandsList = Array.isArray(brandRes?.data)
          ? brandRes.data
          : Array.isArray(brandRes)
            ? brandRes
            : [];
        const productsList = Array.isArray(prodRes?.products)
          ? prodRes.products
          : Array.isArray(prodRes?.data)
            ? prodRes.data
            : Array.isArray(prodRes)
              ? prodRes
              : [];

        setCategories(categoriesList);
        setBrands(dedupeBrands(brandsList));
        setProducts(productsList);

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
      } catch (err) {
        console.error("Data load error", err);
        setBannerSlides([]);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [getCategories, getBrands, getProducts, getMarketingBanners, getImageUrl]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[linear-gradient(180deg,#dff5fb_0%,#eaf7ff_18%,#f3f9ff_46%,#f7fbff_100%)]">
        <div className="w-full pt-0 pb-8 space-y-0">
          <section className="bg-transparent px-0 py-2 md:py-3">
            <div className="mx-auto mb-2 h-9 w-40 skeleton-shimmer rounded-full" />
            <div className="mx-auto h-4 w-72 max-w-full skeleton-shimmer rounded-full" />
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="grid gap-3 px-0 py-4 md:grid-cols-[1.2fr_0.8fr] md:items-center md:py-5">
              <div>
                <div className="mb-3 h-3 w-28 skeleton-shimmer rounded" />
                <div className="h-10 w-full max-w-2xl skeleton-shimmer rounded-2xl" />
              </div>
              <div className="h-10 w-full max-w-sm justify-self-start skeleton-shimmer rounded-full md:justify-self-end" />
            </div>
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="px-0 py-4 md:py-6">
              <SkeletonSectionTitle />
            </div>
            <SkeletonCategoryRow count={8} />
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="px-0 py-4 md:py-6">
              <SkeletonSectionTitle />
            </div>
            <SkeletonBrandRow count={4} />
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="px-0 py-4 md:py-6">
              <SkeletonSectionTitle />
            </div>
            <SkeletonProductRow count={5} />
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="px-0 py-4 md:py-6">
              <SkeletonSectionTitle />
            </div>
            <SkeletonProductRow count={5} />
          </section>

          <section className="rounded-none border-y border-cyan-100/80 bg-white/70 shadow-[0_10px_28px_rgba(20,120,168,0.08)]">
            <div className="px-0 py-4 md:py-6">
              <SkeletonSectionTitle />
            </div>
            <SkeletonProductRow count={5} />
          </section>
        </div>
      </div>
    );
  }

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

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
    <div className="min-h-screen overflow-x-clip bg-[linear-gradient(180deg,#dff5fb_0%,#eaf7ff_18%,#f3f9ff_46%,#f7fbff_100%)]">
      {/* 2. HERO BANNER */}
      {bannerSlides.length > 0 ? (
        <section className="relative w-screen overflow-hidden border-x border-b border-cyan-100/70 shadow-[0_14px_36px_rgba(7,59,118,0.18)] left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]">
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

      <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 pt-0 pb-8 space-y-8 md:space-y-10">
        <section className="overflow-hidden rounded-4xl border border-cyan-100/90 bg-[linear-gradient(180deg,#eff9ff_0%,#e6f3ff_100%)] shadow-[0_16px_40px_rgba(13,101,160,0.12)]">
          <div className="border-b border-cyan-50 px-4 py-4 md:px-6 md:py-5">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.34em] text-sky-600">
              Bulk buy stock
            </p>
            <div className="mt-1 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <h2 className="text-2xl font-black tracking-tight text-slate-950 md:text-[2.6rem]">
                What are you looking for?
              </h2>
              <p className="max-w-xl text-sm leading-6 text-slate-500 md:text-base">
                Search medicine names, brands, or stock items and jump straight
                to the right product.
              </p>
            </div>
          </div>

          <div className="px-4 py-4 md:px-6 md:py-5">
            <form
              onSubmit={handleQuickSearch}
              className="flex items-center gap-2 rounded-full border border-cyan-100 bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(26,128,177,0.12)]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3 px-4">
                <Search className="h-5 w-5 shrink-0 text-sky-500" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  type="text"
                  placeholder="Search medicines, stock, brands..."
                  className="h-11 w-full border-none bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400"
                />
              </div>
              <button
                type="submit"
                className="rounded-full bg-linear-to-r from-cyan-500 to-sky-500 px-7 py-3 text-base font-bold text-white transition-all hover:from-cyan-600 hover:to-sky-600 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={!searchText.trim()}
              >
                Search
              </button>
            </form>

            {searchText.trim() ? (
              <div className="mt-4 rounded-3xl border border-cyan-100 bg-white/90 p-4 shadow-[0_12px_28px_rgba(15,89,137,0.08)]">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-sky-600">
                    Related products
                  </p>
                  <span className="text-xs font-medium text-slate-400">
                    {searchMatches.length} result
                    {searchMatches.length === 1 ? "" : "s"}
                  </span>
                </div>
                {searchMatches.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {searchMatches.map((product, idx) => (
                      <button
                        key={`search-match-${idx}`}
                        type="button"
                        onClick={() => navigateToProduct(product)}
                        className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-left transition-all hover:border-sky-200 hover:bg-sky-50"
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

          <div className="border-t border-cyan-50 px-4 pb-5 md:px-6 md:pb-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-sky-600">
                  Trusted brands
                </p>
                <h3 className="mt-1 text-lg font-black tracking-tight text-slate-950 md:text-2xl">
                  Top Brands
                </h3>
              </div>
              <Link
                href="/brands"
                className="inline-flex items-center gap-1 rounded-full border border-sky-100 bg-white px-4 py-2 text-sm font-semibold text-sky-700 shadow-sm transition-all hover:border-sky-200 hover:bg-sky-50"
              >
                View All <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div
              className="overflow-x-auto rounded-[1.75rem] border border-cyan-100 bg-white/82 p-3 shadow-[0_12px_30px_rgba(22,116,163,0.1)] no-scrollbar"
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
                    className="group flex min-w-44 shrink-0 items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md md:min-w-52"
                  >
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-linear-to-tr from-sky-50 to-emerald-50 ring-1 ring-sky-100">
                      <img
                        src={getBrandImageUrl(brand?.logo)}
                        alt={brand?.name}
                        className="h-8 w-8 object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        Trusted
                      </div>
                      <span className="block truncate text-sm font-semibold text-slate-800">
                        {brand.name}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        <KycBanner kyc={user?.kyc} />

        {/* 3. CATEGORIES */}
        <section className="rounded-3xl border border-cyan-100/80 bg-white/72 p-4 shadow-[0_10px_28px_rgba(20,120,168,0.08)] md:p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-slate-800">Categories</h2>
            <Link
              href="/categories"
              className="text-sky-700 bg-sky-50 px-4 py-1.5 rounded-full text-sm font-semibold flex items-center gap-1 hover:bg-sky-100 transition-all"
            >
              View All <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-4">
            {categories.map((cat, idx) => (
              <Link
                key={`category-card-${idx}`}
                href={`/categories/${getCategorySlug(cat)}`}
                className="group text-center"
              >
                <div className="w-16 h-16 md:w-20 md:h-20 mx-auto rounded-full bg-white flex items-center justify-center overflow-hidden mb-2 border border-slate-100 group-hover:shadow-md group-hover:border-sky-100 transition-all">
                  <img
                    src={getImageUrl(cat?.image)}
                    alt={cat?.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[10px] md:text-xs font-medium text-gray-600 truncate block px-1">
                  {cat?.name}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 5. PRODUCT CAROUSELS */}
        {!products?.length ? (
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
              products={bestSelling}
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
              products={newArrivals}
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
              title="Health essentials"
              products={healthEssentials}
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
            <section className="pt-6 border-t border-cyan-100/80">
              <div className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">
                    All Products
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Explore our complete pharmacy catalog
                  </p>
                </div>
                <Link
                  href="/products"
                  className="text-emerald-700 bg-emerald-50 px-6 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2 hover:bg-emerald-100 transition-all border border-emerald-200"
                >
                  View All <ChevronRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {products.slice(0, 10).map((product, idx) => {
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
    <section className="relative group rounded-3xl border border-cyan-100/80 bg-white/72 p-4 pb-8 shadow-[0_10px_28px_rgba(20,120,168,0.08)] md:p-6 md:pb-8">
      <div className="flex justify-between items-center mb-6 px-1">
        <h2 className="text-xl font-bold text-gray-800">{title}</h2>
      </div>

      {/* Navigation Arrows (Pharma Style: Clean, Blurry White) */}
      <div className="absolute top-[46%] -translate-y-1/2 left-0 right-0 flex justify-between px-2 z-30 pointer-events-none">
        <button
          onClick={() => scroll("left")}
          className="p-2.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg border border-gray-200 text-sky-700 pointer-events-auto opacity-0 group-hover:opacity-100 transition-all hover:bg-sky-600 hover:text-white"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          onClick={() => scroll("right")}
          className="p-2.5 rounded-full bg-white/90 backdrop-blur-md shadow-lg border border-gray-200 text-sky-700 pointer-events-auto opacity-0 group-hover:opacity-100 transition-all hover:bg-sky-600 hover:text-white"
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
              className="min-w-45 md:min-w-60 shrink-0 border border-gray-100 rounded-2xl p-4 relative hover:shadow-xl hover:border-sky-100 transition-all bg-white"
            >
              {/* Wishlist */}
              <button
                onClick={() =>
                  toggleWishlist?.({
                    _id: product._id,
                    name: product.productName,
                    price: product.sellingPrice,
                    image: getProductImageUrl(img),
                    unit: product.packSize || "1 unit",
                  })
                }
                className={`absolute top-3 right-3 p-1.5 rounded-full z-10 transition-colors ${
                  wished
                    ? "bg-red-50 text-red-500"
                    : "bg-gray-50 text-gray-400 hover:text-red-500"
                }`}
              >
                <Heart className={`w-4 h-4 ${wished ? "fill-current" : ""}`} />
              </button>

              {/* Product Image */}
              <Link href={`/products/${getProductSlug(product)}`}>
                <div className="h-32 md:h-40 w-full flex items-center justify-center mb-4">
                  <img
                    src={
                      getProductImageUrl(img) ||
                      "https://placehold.co/200x150?text=No+Image"
                    }
                    alt={product.productName}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              </Link>

              {/* Info */}
              <div className="space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-sky-700 font-bold text-lg">
                    ₹{product.sellingPrice}
                  </span>
                  <span className="text-[10px] text-gray-400 font-medium">
                    {product.packSize}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-gray-700 capitalize line-clamp-2 min-h-10">
                  {product.productName}
                </h3>
              </div>

              {/* Action Area */}
              <div className="mt-4">
                {cartItem ? (
                  <div className="flex items-center justify-between bg-teal-50 rounded-xl border border-teal-200 p-1">
                    <button
                      onClick={() =>
                        updateCartQty(
                          product._id,
                          cartItem.qty - (product.minOrderQty || 1),
                        )
                      }
                      className="p-1.5 text-sky-700 hover:bg-white rounded-lg transition-colors"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-bold text-teal-800 text-sm">
                      {cartItem.qty}
                    </span>
                    <button
                      onClick={() =>
                        updateCartQty(product._id, cartItem.qty + 1)
                      }
                      disabled={cartItem.qty >= product.stockQuantity}
                      className="p-1.5 text-sky-700 hover:bg-white rounded-lg transition-colors disabled:opacity-30"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleAdd(product)}
                    disabled={outOfStock}
                    className={`w-full py-2.5 rounded-xl font-bold text-xs tracking-widest uppercase transition-all ${
                      outOfStock
                        ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                        : "bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-700 hover:text-white"
                    }`}
                  >
                    {outOfStock ? "Out of Stock" : "Add to Cart"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default HomePage;
