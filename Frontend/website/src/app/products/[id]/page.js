"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import DOMPurify from "dompurify";
import {
  ArrowRight,
  BadgePercent,
  ChevronLeft,
  Heart,
  Minus,
  Plus,
  Share2,
  ShoppingCart,
  ShieldCheck,
  Star,
  Truck,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2,
} from "lucide-react";
import { useAppContext } from "@/context/context";
import { getProductSlug, normalizeProduct, parseProductSlugOrId, slugify } from "@/utils/product";
import { showToast } from "@/utils/toast";
import * as api from "@/api";

const isMongoId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slugOrId = params?.id;
  const { getProductById, getProducts, addToCart, token, user, toggleWishlist, isInWishlist } = useAppContext();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [similarProduct, setSimilarProducts] = useState([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const similarScrollRef = useRef(null);

  // Serviceability State
  const [pincode, setPincode] = useState("");
  const [checkingPincode, setCheckingPincode] = useState(false);
  const [serviceability, setServiceability] = useState(null);

  useEffect(() => {
    if (!slugOrId) return;
    setLoading(true);

    const { id } = parseProductSlugOrId(slugOrId);
    const effectiveId = id || (isMongoId(slugOrId) ? slugOrId : null);

    if (effectiveId) {
      getProductById(effectiveId)
        .then((data) => {
          const normalized = normalizeProduct(data);
          setProduct(normalized);
          if (normalized?.minOrderQty) setQty(normalized.minOrderQty);
        })
        .finally(() => setLoading(false));
      return;
    }

    getProducts()
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data ?? [];
        const name = decodeURIComponent(slugOrId).replace(/-/g, " ");
        const found = list.find(
          (item) =>
            slugify(item.productName || item.name || "") === slugOrId ||
            getProductSlug(item) === slugOrId ||
            (item.productName || item.name || "").toLowerCase() === name.toLowerCase(),
        );
        const normalized = found ? normalizeProduct(found) : null;
        setProduct(normalized);
        if (normalized?.minOrderQty) setQty(normalized.minOrderQty);
      })
      .finally(() => setLoading(false));
  }, [slugOrId, getProductById, getProducts]);

  useEffect(() => {
    if (!product?.categoryName) return;
    setLoadingSimilar(true);
    getProducts({ category: product.categoryName })
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data ?? [];
        const similar = list
          .filter((item) => item._id !== product._id)
          .slice(0, 10)
          .map((item) => normalizeProduct(item));
        setSimilarProducts(similar);
      })
      .finally(() => setLoadingSimilar(false));
  }, [product?.categoryName, product?._id, getProducts]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#f8fafc_0%,#eef6ff_38%,#ffffff_100%)]">
        <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur">
          <div className="mx-auto max-w-7xl px-4 py-3">
            <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8">
          <div className="grid animate-pulse gap-8 xl:grid-cols-[1.05fr_1.15fr]">
            <section className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-[0_18px_55px_rgba(15,23,42,0.08)] md:p-6">
                <div className="rounded-3xl border border-slate-200 bg-slate-100 p-4 md:p-8">
                  <div className="aspect-square w-full rounded-2xl bg-slate-200" />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3">
                {[...Array(4)].map((_, idx) => (
                  <div key={idx} className="aspect-square rounded-2xl bg-slate-200" />
                ))}
              </div>
            </section>
            <section className="space-y-4">
              <div className="h-8 w-3/4 rounded bg-slate-200" />
              <div className="h-5 w-1/3 rounded bg-slate-200" />
              <div className="h-10 w-1/2 rounded bg-slate-200" />
              <div className="space-y-2 pt-2">
                <div className="h-4 w-full rounded bg-slate-200" />
                <div className="h-4 w-11/12 rounded bg-slate-200" />
                <div className="h-4 w-10/12 rounded bg-slate-200" />
              </div>
              <div className="pt-4">
                <div className="h-12 w-full rounded-2xl bg-slate-200" />
              </div>
              <div className="h-12 w-full rounded-2xl bg-slate-200" />
            </section>
          </div>
        </main>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <p className="font-medium text-gray-500">Product not found</p>
      </div>
    );
  }

  const imageList = (Array.isArray(product.images) && product.images.length > 0)
    ? product.images.filter((img) => typeof img === "string" && img.trim() !== "")
    : [product?.image].filter((img) => typeof img === "string" && img.trim() !== "");

  if (imageList.length === 0) {
    imageList.push("https://placehold.co/700?text=No+Image");
  }
  const minQty = product.minOrderQty ?? 1;
  const maxQty = Math.min(product.stockQuantity ?? 9999, 9999);
  const basePrice = Number(product.sellingPrice ?? product.price ?? 0);
  const mrpValue = Number(product.mrp ?? basePrice);
  const hasValidMrp = Number.isFinite(mrpValue) && mrpValue > 0;
  const discountPercent = Math.max(0, Math.min(100, Number(product.discountPercent || 0)));
  const discountAmount = (basePrice * discountPercent) / 100;
  const discountedPrice = Math.max(0, basePrice - discountAmount);
  const gstPercentValue = Math.max(0, Number(product.gstPercent || 0));
  const gstAmount = gstPercentValue > 0 ? (discountedPrice * gstPercentValue) / 100 : 0;
  const saveAmount = Math.max(0, basePrice - discountedPrice);
  const totalBeforeGst = Number(discountedPrice * qty).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const showDiscount = discountPercent > 0;
  const wished = isInWishlist?.(product._id);

  const descriptionHtml = DOMPurify.sanitize(String(product.description || product.composition || ""), {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "ul", "ol", "li", "p", "br"],
    ALLOWED_ATTR: [],
  });
  const ingredientsHtml = DOMPurify.sanitize(String(product.ingredients || product.composition || ""), {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "ul", "ol", "li", "p", "br"],
    ALLOWED_ATTR: [],
  });
  const keyUsesHtml = DOMPurify.sanitize(String(product.keyUses || ""), {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "ul", "ol", "li", "p", "br"],
    ALLOWED_ATTR: [],
  });
  const safetyHtml = DOMPurify.sanitize(String(product.safetyInformation || ""), {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "ul", "ol", "li", "p", "br"],
    ALLOWED_ATTR: [],
  });

  const handleAddToCart = async () => {
    if (!token) return router.push("/login");
    if (user?.kyc !== "APPROVED") {
      showToast("Complete KYC verification to order.", "info", "KYC Required");
      return router.push("/profile");
    }
    try {
      await addToCart(product._id, qty);
      showToast("Added to cart");
      router.push("/cart");
    } catch (error) {
      showToast("Failed to add to cart", "error");
    }
  };

  const handleBuyNow = async () => {
    if (!token) return router.push("/login");
    if (user?.kyc !== "APPROVED") {
      showToast("Complete KYC verification to order.", "info", "KYC Required");
      return router.push("/profile");
    }
    try {
      await addToCart(product._id, qty);
      router.push("/cart");
    } catch (error) {
      showToast("Failed to process Buy Now", "error");
    }
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const shareData = {
      title: product.name,
      text: product?.name ? `${product.name} - ${formatMoney(basePrice)}` : undefined,
      url,
    };

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share(shareData);
        showToast("Shared successfully");
        return;
      } catch (error) {
        if (error?.name !== "AbortError" && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(url || "").then(() => showToast("Link copied to clipboard"));
          return;
        }
      }
    }

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url || "").then(() => showToast("Link copied to clipboard"));
    } else {
      showToast("Share not supported on this device");
    }
  };

  const handleCheckServiceability = async () => {
    if (pincode.length !== 6) {
      showToast("Please enter a valid 6-digit pincode", "info");
      return;
    }
    setCheckingPincode(true);
    setServiceability(null);
    try {
      const res = await api.checkServiceability(pincode, product.weight || 0.5);
      setServiceability(res);
    } catch (err) {
      setServiceability({ error: err.message || "Failed to check serviceability" });
    } finally {
      setCheckingPincode(false);
    }
  };

  const handleDecreaseQty = () => {
    if (qty <= minQty) {
      showToast(`Minimum buy quantity is ${minQty} unit${minQty > 1 ? "s" : ""}.`, "info");
      return;
    }
    setQty(Math.max(minQty, qty - 1));
  };

  const handleIncreaseQty = () => {
    if (qty >= maxQty) {
      showToast(`Only ${maxQty} stock quantity are present.`, "error");
      return;
    }
    setQty(Math.min(maxQty, qty + 1));
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,#f8fafc_0%,#eef6ff_38%,#ffffff_100%)]">
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 py-3">
          <button
            onClick={() => router.back()}
            className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-600 transition hover:text-blue-600"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        <div className="grid gap-12 xl:grid-cols-[1.1fr_1.1fr]">
          <section className="space-y-6">
            <div className="relative overflow-hidden rounded-[40px] border border-slate-200 bg-white p-5 shadow-[0_22px_75px_rgba(15,23,42,0.08)] md:p-10">
              <div className="flex aspect-square items-center justify-center rounded-3xl bg-linear-to-br from-slate-50 to-white">
                <img
                  src={imageList[activeImage]}
                  alt={product.name}
                  className="h-full w-full object-contain mix-blend-multiply transition-transform duration-500 hover:scale-105"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = "https://placehold.co/600?text=No+Image";
                  }}
                />
              </div>

              <button
                onClick={() => toggleWishlist?.(product._id)}
                className="absolute right-8 top-8 rounded-full bg-white/80 p-3.5 text-slate-400 shadow-xl backdrop-blur-md transition-all hover:scale-110 hover:text-rose-500 active:scale-95"
              >
                <Heart className={`h-6 w-6 transition-colors ${wished ? "fill-rose-500 text-rose-500" : ""}`} />
              </button>

              {imageList.length > 1 && (
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  {imageList.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveImage(idx)}
                      className={`group relative h-20 w-20 overflow-hidden rounded-2xl border-2 transition-all hover:scale-105 ${
                        activeImage === idx ? "border-blue-500 ring-4 ring-blue-100" : "border-slate-100 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img}
                        alt="thumb"
                        className="h-full w-full object-contain"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = "https://placehold.co/120?text=No+Image";
                        }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Pincode Serviceability Section */}
            <div className="rounded-[32px] border border-blue-100 bg-linear-to-br from-blue-50 to-white p-6 shadow-sm">
                <div className="flex items-center gap-2 mb-4">
                    <MapPin className="text-blue-600 h-5 w-5" />
                    <h3 className="font-bold text-slate-800">Check Delivery Availability</h3>
                </div>
                
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            maxLength={6}
                            value={pincode}
                            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                            placeholder="Enter 6-digit Pincode"
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 focus:border-blue-500 focus:ring-4 focus:ring-blue-50 transition-all outline-none"
                        />
                    </div>
                    <button
                        onClick={handleCheckServiceability}
                        disabled={checkingPincode}
                        className="rounded-2xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-100 transition hover:bg-blue-700 disabled:bg-blue-300 flex items-center gap-2"
                    >
                        {checkingPincode ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check"}
                    </button>
                </div>

                {serviceability && (
                    <div className="mt-4 animate-in fade-in slide-in-from-top-2 duration-300">
                        {serviceability.error ? (
                            <div className="flex items-center gap-2 text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-100">
                                <AlertCircle size={16} />
                                <p className="text-xs font-bold">{serviceability.error}</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {serviceability.available ? (
                                    <>
                                        <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 p-3 rounded-xl border border-emerald-100">
                                            <CheckCircle2 size={16} />
                                            <p className="text-xs font-bold">Delivery available to your location</p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="bg-white p-3 rounded-xl border border-slate-100 flex items-center gap-2">
                                                <Clock size={14} className="text-blue-500" />
                                                <div>
                                                    <p className="text-[10px] text-slate-400 font-bold uppercase">Estimated Delivery</p>
                                                    <p className="text-xs font-bold text-slate-700">{serviceability.etd || "2-4 Working Days"}</p>
                                                </div>
                                            </div>
                                            <div className="bg-white p-3 rounded-xl border border-slate-100 flex items-center gap-2">
                                                <BadgePercent size={14} className="text-blue-500" />
                                                <div>
                                                    <p className="text-[10px] text-slate-400 font-bold uppercase">Payment</p>
                                                    <p className="text-xs font-bold text-slate-700">{serviceability.cod === 1 ? "COD Available" : "Online Only"}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex items-center gap-2 text-amber-700 bg-amber-50 p-3 rounded-xl border border-amber-100">
                                        <AlertCircle size={16} />
                                        <p className="text-xs font-bold">Currently not serviceable at this pincode</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/80 p-4">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-bold text-emerald-700">100% Genuine Medicines</p>
                    <p className="text-xs text-emerald-600">Quality verified products</p>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-sky-100 bg-sky-50/80 p-4">
                <div className="flex items-center gap-3">
                  <Truck className="h-5 w-5 shrink-0 text-sky-600" />
                  <div>
                    <p className="text-sm font-bold text-sky-700">Shiprocket Delivery</p>
                    <p className="text-xs text-sky-600">Tracked & Insured Shipments</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div className="rounded-[40px] border border-slate-200 bg-white p-6 shadow-[0_22px_75px_rgba(15,23,42,0.08)] md:p-10">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-bold text-blue-700 ring-1 ring-blue-100">
                    <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                    Highly rated
                    </span>
                    {product.hsnCode && (
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-600">
                        HSN {product.hsnCode}
                    </span>
                    )}
                </div>
                <button onClick={handleShare} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-50 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600">
                    <Share2 className="h-5 w-5" />
                </button>
              </div>

              <h1 className="text-3xl font-black tracking-tight text-slate-900 md:text-5xl">{product.name}</h1>
              {product.brand && (
                <Link href={`/brands/${slugify(product.brand)}`} className="mt-3 inline-flex text-base font-bold text-blue-600 hover:underline">
                  {product.brand}
                </Link>
              )}

              <div className="mt-3 text-base font-medium text-slate-500">{product.packSize || product.unit || ""}</div>

              <div className="mt-8 overflow-hidden rounded-[32px] border border-slate-100 bg-linear-to-br from-white to-slate-50 p-6 shadow-xs">
                <div className="grid gap-6 md:grid-cols-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">MRP</p>
                    <p className="mt-1 text-3xl font-black text-slate-900">{formatMoney(hasValidMrp ? mrpValue : basePrice)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Selling Price</p>
                    <p className={`mt-1 text-3xl font-black text-slate-400 ${showDiscount ? "line-through decoration-rose-500/30" : ""}`}>
                      {formatMoney(basePrice)}
                    </p>
                  </div>
                </div>

                {showDiscount && (
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-2 text-sm font-black text-emerald-700 ring-1 ring-emerald-100">
                        <BadgePercent className="h-4 w-4" />
                        {discountPercent.toFixed(0)}% OFF
                    </div>
                    <p className="text-sm font-bold text-slate-500">Save {formatMoney(saveAmount)} instantly</p>
                    </div>
                )}

                <div className="mt-6 border-t border-slate-200/60 pt-6">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Discounted Price</p>
                  <p className="mt-1 text-5xl font-black text-blue-600">{formatMoney(discountedPrice)}</p>
                  <p className="mt-2 text-xs font-bold text-slate-400">
                    GST {gstPercentValue > 0 ? `(${gstPercentValue.toFixed(2)}%)` : ""} is applied at checkout.
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                <div className="flex items-center rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                  <button
                    onClick={handleDecreaseQty}
                    className={`rounded-xl p-2 text-slate-500 transition hover:bg-slate-50 ${qty <= minQty ? "opacity-30 cursor-not-allowed" : ""}`}
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span className="min-w-16 px-4 text-center text-xl font-black text-slate-900">{qty}</span>
                  <button
                    onClick={handleIncreaseQty}
                    className={`rounded-xl p-2 text-slate-500 transition hover:bg-slate-50 ${qty >= maxQty ? "opacity-30 cursor-not-allowed" : ""}`}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>

                <button
                  onClick={handleAddToCart}
                  disabled={(product.stockQuantity ?? 0) <= 0}
                  className="inline-flex flex-1 items-center justify-center gap-3 rounded-2xl bg-blue-600 px-8 py-4 text-base font-black text-white shadow-xl shadow-blue-200 transition hover:bg-blue-700 hover:scale-[1.02] active:scale-95 disabled:scale-100 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                >
                  <ShoppingCart className="h-5 w-5" />
                  {(product.stockQuantity ?? 0) <= 0 ? "Out of Stock" : "Add to Cart"}
                </button>

                <button
                  onClick={handleBuyNow}
                  disabled={(product.stockQuantity ?? 0) <= 0}
                  className="inline-flex flex-1 items-center justify-center gap-3 rounded-2xl bg-slate-900 px-8 py-4 text-base font-black text-white shadow-xl shadow-slate-200 transition hover:bg-black hover:scale-[1.02] active:scale-95 disabled:scale-100 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
                >
                  Buy Now
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Subtotal</p>
                    <p className="mt-1 text-2xl font-black text-slate-800">₹{totalBeforeGst}</p>
                  </div>
                  <div className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-widest max-w-[140px]">Prices inclusive of all discounts</div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="mx-auto mt-12 grid max-w-7xl gap-8 md:grid-cols-2">
          <div id="description" className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-black text-slate-900 mb-6">Product Description</h2>
            <div className="text-sm leading-7 text-slate-600">
              {product.description ? (
                <div className="space-y-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
              ) : (
                <p className="italic text-slate-400">No description available for this product.</p>
              )}
            </div>
            <div className="mt-8 flex gap-3">
                <div className="flex-1 rounded-2xl bg-blue-50 p-4 border border-blue-100">
                    <p className="text-[10px] font-black text-blue-400 uppercase mb-1">GST Rate</p>
                    <p className="text-sm font-bold text-blue-700">{gstPercentValue.toFixed(2)}% Applied</p>
                </div>
                {product.expiryDate && (
                    <div className="flex-1 rounded-2xl bg-rose-50 p-4 border border-rose-100">
                        <p className="text-[10px] font-black text-rose-400 uppercase mb-1">Expiry Date</p>
                        <p className="text-sm font-bold text-rose-700">{new Date(product.expiryDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                    </div>
                )}
            </div>
          </div>

          <div id="ingredients" className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-black text-slate-900 mb-6">Composition & Ingredients</h2>
            <div className="text-sm leading-7 text-slate-600">
              {product.ingredients ? (
                <div dangerouslySetInnerHTML={{ __html: ingredientsHtml }} />
              ) : product.composition ? (
                <p className="font-medium text-slate-700">{product.composition}</p>
              ) : (
                <p className="italic text-slate-400">Composition details are available in the product description.</p>
              )}
            </div>
          </div>

          <div id="key-uses" className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-black text-slate-900 mb-6">Key Therapeutic Uses</h2>
            <div className="text-sm leading-7 text-slate-600">
              {product.keyUses ? (
                <div className="space-y-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" dangerouslySetInnerHTML={{ __html: keyUsesHtml }} />
              ) : (
                <ul className="list-disc space-y-3 pl-5">
                  <li>Use as directed on the label or by your healthcare provider.</li>
                  <li>Check pack information for product-specific instructions.</li>
                  <li>Keep out of reach of children and pets.</li>
                  <li>Store in a cool, dry place away from direct sunlight.</li>
                </ul>
              )}
            </div>
          </div>

          <div id="safety" className="rounded-[32px] border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-xl font-black text-slate-900 mb-6">Safety Information</h2>
            <div className="text-sm leading-7 text-slate-600">
              {product.safetyInformation ? (
                <div className="space-y-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5" dangerouslySetInnerHTML={{ __html: safetyHtml }} />
              ) : (
                <p className="leading-relaxed">Please consult your physician before starting any medication. Store in a cool, dry place. If you experience any hypersensitivity or side effects, discontinue use and contact a healthcare professional immediately.</p>
              )}
            </div>
          </div>
        </section>

        {loadingSimilar ? (
          <div className="mt-16 flex items-center justify-center py-20">
            <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
          </div>
        ) : similarProduct.length > 0 ? (
          <section className="mt-16">
            <div className="flex items-center justify-between mb-8 px-2">
                <h2 className="text-3xl font-black text-slate-900">Similar Products</h2>
                <div className="flex gap-2">
                    <button onClick={() => similarScrollRef.current?.scrollBy({ left: -300, behavior: 'smooth' })} className="h-10 w-10 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50">
                        <ChevronLeft size={20} />
                    </button>
                    <button onClick={() => similarScrollRef.current?.scrollBy({ left: 300, behavior: 'smooth' })} className="h-10 w-10 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50">
                        <ArrowRight size={20} />
                    </button>
                </div>
            </div>
            <div ref={similarScrollRef} className="flex gap-6 overflow-x-auto pb-10 no-scrollbar scroll-smooth">
              {similarProduct.map((item, index) => (
                <Link
                  key={`${String(item?._id ?? getProductSlug(item) ?? item?.name ?? "similar-product")}-${index}`}
                  href={`/products/${getProductSlug(item)}`}
                  className="group w-64 shrink-0 rounded-[32px] border border-slate-100 bg-white p-5 shadow-sm transition-all hover:shadow-2xl hover:-translate-y-2"
                >
                  <div className="mb-4 flex h-48 w-full items-center justify-center rounded-2xl bg-slate-50/50 p-4 transition-colors group-hover:bg-blue-50/30">
                    <img
                      src={item.image || "https://placehold.co/300?text=No+Image"}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain mix-blend-multiply transition-transform group-hover:scale-110"
                    />
                  </div>
                  <p className="mb-2 text-xl font-black text-blue-600">₹{item.price}</p>
                  <h3 className="mb-4 min-h-10 text-sm font-bold text-slate-800 line-clamp-2 leading-relaxed">{item.name}</h3>
                  <button
                    onClick={(event) => {
                      event.preventDefault();
                      addToCart(item._id, item.minOrderQty || 1);
                    }}
                    className="w-full rounded-xl bg-slate-900 py-3 text-[10px] font-black uppercase tracking-widest text-white transition hover:bg-blue-600"
                  >
                    Quick Add
                  </button>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
