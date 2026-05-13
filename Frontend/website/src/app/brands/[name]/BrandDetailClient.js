"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getProductSlug, normalizeProducts, slugify } from "@/utils/product";
import { Heart, ArrowLeft } from "lucide-react";
import { useAppContext } from "@/context/context";
import { ProductCard } from "@/components/ProductCard";
import { SkeletonProductGrid } from "@/components/Skeleton";
import { showToast } from "@/utils/toast";

export default function BrandDetailClient({ initialBrandName, initialProducts, initialTotal }) {
  const params = useParams();
  const slug = params?.name || "";
  const {
    getProducts,
    getBrands,
    toggleWishlist,
    isInWishlist,
    addToCart,
    updateCartQty,
    cartItems,
    getProductImageUrl,
    token,
    user,
  } = useAppContext();

  const [brandName, setBrandName] = useState(initialBrandName || "");
  const [products, setProducts] = useState(initialProducts || []);
  const [loading, setLoading] = useState(!initialProducts);
  const [notFound, setNotFound] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(initialTotal || 0);

  useEffect(() => {
    if (initialProducts) {
        setProducts(initialProducts);
        setBrandName(initialBrandName);
        setTotal(initialTotal);
        setLoading(false);
        return;
    }
    if (!slug) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    getBrands()
      .then((res) => {
        const list = res?.data ?? (Array.isArray(res) ? res : []);
        const brand = list.find((b) => slugify(b?.name || "") === slug);
        if (!brand) {
          setNotFound(true);
          setBrandName(decodeURIComponent(slug).replace(/-/g, " "));
          setProducts([]);
          setLoading(false);
          return;
        }
        const name = brand.name || "";
        setBrandName(name);
        return getProducts({
          brand: name,
          limit: pageSize,
          skip: (page - 1) * pageSize,
        });
      })
      .then((res) => {
        if (!res) return;
        const list = Array.isArray(res?.products)
          ? res.products
          : Array.isArray(res)
            ? res
            : (res?.data ?? []);
        setProducts(normalizeProducts(list));
        setTotal(Number(res?.total) || list.length || 0);
      })
      .catch(() => {
        setProducts([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [slug, getProducts, getBrands, page, pageSize, initialBrandName, initialProducts, initialTotal]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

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
      <Link
        href="/brands"
        className="inline-flex items-center gap-2 text-teal-700 hover:text-teal-800 font-medium mb-6 group"
      >
        <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> Back to Brands
      </Link>
      
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 capitalize">
            {brandName || decodeURIComponent(slug).replace(/-/g, " ")}
          </h1>
          {!loading && (
            <p className="text-slate-500 mt-1">
              Showing {products.length} products from this brand
            </p>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonProductGrid count={10} />
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-slate-100 shadow-sm">
          <div className="w-20 h-20 rounded-full bg-slate-50 flex items-center justify-center text-slate-300 mb-4">
             <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
          </div>
          <p className="text-lg font-semibold text-slate-600">No products found</p>
          <p className="text-sm text-slate-400">This brand currently has no listed products.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {products.map((product) => {
              const wished = isInWishlist?.(product._id);
              const cartItem = cartItems?.find((item) => item._id === product._id);
              const img = product?.productImages?.[0] || product?.image;
              const discountPercent = product.discountPercent || 0;

              return (
                <ProductCard
                  key={product._id}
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
                  badgeText={discountPercent > 0 ? `${discountPercent}% OFF` : ""}
                />
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-12 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => {
                  setPage((prev) => Math.max(1, prev - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              
              <div className="flex items-center gap-2">
                {[...Array(totalPages)].map((_, i) => {
                  const p = i + 1;
                  if (p === 1 || p === totalPages || (p >= page - 1 && p <= page + 1)) {
                    return (
                      <button
                        key={p}
                        onClick={() => {
                          setPage(p);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-10 h-10 rounded-xl text-sm font-bold transition-all ${
                          page === p 
                            ? "bg-blue-600 text-white shadow-lg shadow-blue-200" 
                            : "bg-white text-slate-600 border border-slate-200 hover:border-blue-300"
                        }`}
                      >
                        {p}
                      </button>
                    );
                  }
                  if (p === page - 2 || p === page + 2) {
                    return <span key={p} className="text-slate-400">...</span>;
                  }
                  return null;
                })}
              </div>

              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setPage((prev) => Math.min(totalPages, prev + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
