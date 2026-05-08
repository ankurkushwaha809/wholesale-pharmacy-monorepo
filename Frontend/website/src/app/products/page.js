"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  extractIdString,
  getProductSlug,
  normalizeProducts,
} from "@/utils/product";
import { Heart, ChevronLeft } from "lucide-react";
import { useAppContext } from "@/context/context";
import { MedicineLoading } from "@/components/MedicineLoading";
import { ProductCard } from "@/components/ProductCard";
import { SkeletonProductGrid } from "@/components/Skeleton";
import { showToast } from "@/utils/toast";

export default function ProductsPage() {
  const {
    getProducts,
    toggleWishlist,
    isInWishlist,
    addToCart,
    updateCartQty,
    cartItems,
    token,
    user,
    getProductImageUrl,
  } = useAppContext();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(24);
  const [total, setTotal] = useState(0);
  const [hasMoreProducts, setHasMoreProducts] = useState(true);
  const loadMoreTriggerRef = useRef(null);

  const mergeProducts = useCallback((prev, incoming) => {
    const map = new Map();

    [...prev, ...incoming].forEach((item, idx) => {
      const id = extractIdString(item?._id);
      const key = id || getProductSlug(item) || `fallback-${idx}`;
      if (!map.has(key)) {
        map.set(key, item);
      }
    });

    return Array.from(map.values());
  }, []);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    getProducts({ limit: pageSize, skip: (page - 1) * pageSize })
      .then((res) => {
        const list = Array.isArray(res?.products)
          ? res.products
          : Array.isArray(res)
            ? res
            : (res?.data ?? []);
        const normalizedList = normalizeProducts(list);
        const normalizedTotal = Number(res?.total);
        const hasServerTotal =
          Number.isFinite(normalizedTotal) && normalizedTotal > 0;
        const hasInferredNextPage = list.length >= pageSize;

        setProducts(normalizedList);
        setHasMoreProducts(
          hasServerTotal
            ? normalizedList.length < normalizedTotal
            : hasInferredNextPage,
        );
        setTotal(
          hasServerTotal
            ? normalizedTotal
            : (page - 1) * pageSize +
                list.length +
                (hasInferredNextPage ? 1 : 0),
        );
      })
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [getProducts, pageSize]);

  const loadMoreProducts = useCallback(async () => {
    if (loading || loadingMore || !hasMoreProducts) return;

    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await getProducts({
        limit: pageSize,
        skip: (nextPage - 1) * pageSize,
      });
      const list = Array.isArray(res?.products)
        ? res.products
        : Array.isArray(res)
          ? res
          : (res?.data ?? []);
      const normalizedList = normalizeProducts(list);
      const normalizedTotal = Number(res?.total);
      const hasServerTotal =
        Number.isFinite(normalizedTotal) && normalizedTotal > 0;

      setProducts((prev) => mergeProducts(prev, normalizedList));
      setPage(nextPage);
      setHasMoreProducts(
        hasServerTotal
          ? nextPage * pageSize < normalizedTotal
          : normalizedList.length >= pageSize,
      );
      setTotal((prev) => {
        if (hasServerTotal) return normalizedTotal;
        return Math.max(
          prev,
          nextPage * pageSize + (normalizedList.length >= pageSize ? 1 : 0),
        );
      });
    } catch {
      setHasMoreProducts(false);
    } finally {
      setLoadingMore(false);
    }
  }, [
    getProducts,
    hasMoreProducts,
    loading,
    loadingMore,
    mergeProducts,
    page,
    pageSize,
  ]);

  useEffect(() => {
    const target = loadMoreTriggerRef.current;
    if (!target || !hasMoreProducts) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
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
  }, [hasMoreProducts, loadMoreProducts]);

  const handleAdd = async (product) => {
    if (!token) {
      window.location.href = "/login";
      return;
    }
    if (user?.kyc !== "APPROVED") {
      const msg = user?.kyc === "PENDING" 
        ? "KYC Under Review - Please wait for approval."
        : "Complete KYC to add to cart.";
      const title = user?.kyc === "PENDING" ? "Under Review" : "KYC Required";
      showToast(msg, "info", title);
      return;
    }
    try {
      await addToCart(product._id, product.minOrderQty ?? 1);
      showToast("Added to cart");
    } catch (err) {
      showToast(err?.message || "Could not add to cart.", "error");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Header Section */}
      <section className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <Link
            href="/"
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ChevronLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-teal-800 tracking-tight">
              All Products
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Browse our complete pharmaceutical catalog
            </p>
          </div>
        </div>
        <div className="inline-block bg-teal-50 rounded-full px-4 py-2 text-sm font-semibold text-teal-700 border border-teal-200">
          {products.length} products available
        </div>
      </section>

      {/* Loading State */}
      {loading ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-teal-100 bg-teal-50/60 px-4 py-3 text-sm font-medium text-teal-700">
            Loading products...
          </div>
          <SkeletonProductGrid count={20} />
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="w-24 h-24 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 mb-4">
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
                d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
              />
            </svg>
          </div>
          <p className="text-lg font-semibold text-gray-600 mb-2">
            No products found
          </p>
          <p className="text-sm text-gray-500 mb-4">
            Check back soon for our latest offerings
          </p>
          <Link
            href="/"
            className="text-teal-700 font-semibold hover:underline"
          >
            ← Return to Home
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 justify-items-center">
          {products.map((product, idx) => {
            const productId = extractIdString(product?._id);
            const wished = isInWishlist?.(productId || product._id);
            const cartItem = cartItems.find(
              (item) => extractIdString(item?._id) === productId,
            );
            const img = product?.productImages?.[0] || product?.image;
            const discountPercent = product.discountPercent || 0;
            const stableKey =
              productId || getProductSlug(product) || `product-card-${idx}`;

            return (
              <div key={stableKey} className="w-full max-w-64">
                <ProductCard
                  product={product}
                  cartItem={cartItem}
                  wished={wished}
                  onAdd={() => handleAdd(product)}
                  onUpdateQty={updateCartQty}
                  onToggleWishlist={() =>
                    toggleWishlist?.({
                      _id: product._id,
                      name: product.productName || product.name,
                      price: product.sellingPrice || product.price,
                      image: getProductImageUrl?.(img),
                      unit: product.packSize || product.unit || "1 unit",
                    })
                  }
                  imageUrl={getProductImageUrl?.(img)}
                  showBadge={discountPercent > 0}
                  badgeText={
                    discountPercent > 0 ? `${discountPercent}% OFF` : ""
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {!loading && hasMoreProducts && (
        <div
          ref={loadMoreTriggerRef}
          className="mt-12 flex justify-center py-4"
        >
          {loadingMore ? (
            <MedicineLoading
              message="Loading more medicine..."
              className="py-6"
            />
          ) : (
            <div className="h-10" aria-hidden="true" />
          )}
        </div>
      )}
    </div>
  );
}
