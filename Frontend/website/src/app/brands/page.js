"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAppContext } from "@/context/context";
import * as api from "@/api";
import { getBrandSlug } from "@/utils/product";
import { SkeletonBrandRow } from "@/components/Skeleton";

const dedupeBrands = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];

  for (const brand of list) {
    if (!brand || typeof brand !== "object") continue;
    const nameKey = String(brand?.name || "")
      .trim()
      .toLowerCase();
    const logoKey = String(brand?.logo || "")
      .trim()
      .toLowerCase();
    if (!nameKey && !logoKey) continue;

    const rawId = brand?._id;
    const idKey =
      typeof rawId === "string" || typeof rawId === "number"
        ? String(rawId).trim()
        : "";
    const key = idKey || `${nameKey}|${logoKey}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(brand);
  }

  return result;
};

export default function BrandsPage() {
  const { getBrandImageUrl } = useAppContext();
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  useEffect(() => {
    setLoading(true);
    api
      .getBrands()
      .then((res) => {
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.data)
            ? res.data.data
            : Array.isArray(res)
              ? res
              : [];
        setBrands(dedupeBrands(list));
        setPage(1);
      })
      .catch(() => setBrands([]))
      .finally(() => setLoading(false));
  }, []);

  const total = brands.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const visibleBrands = brands.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Brands</h1>

      {loading ? (
        <>
          <div className="animate-pulse bg-gray-200 rounded h-8 w-48 mb-6" />
          <SkeletonBrandRow count={10} />
        </>
      ) : brands.length === 0 ? (
        <div className="flex justify-center items-center py-20">
          <p className="text-gray-500">No brands found.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
            {visibleBrands.map((brand, i) => (
              <Link
                key={brand._id || `${page}-${i}`}
                href={`/brands/${getBrandSlug(brand)}`}
                className="flex flex-col items-center p-6 border-2 border-gray-100 rounded-2xl hover:border-teal-300 hover:shadow-xl transition-all bg-white group"
              >
                <div className="h-20 w-full flex items-center justify-center mb-4">
                  <img
                    src={
                      getBrandImageUrl(brand?.logo) ||
                      "https://placehold.co/150x80?text=No+Logo"
                    }
                    alt={brand?.name || "Brand"}
                    className="max-w-full max-h-full object-contain"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = "https://placehold.co/150x80?text=No+Logo";
                    }}
                  />
                </div>
                <span className="text-sm font-semibold text-gray-700 group-hover:text-teal-700 transition-colors text-center line-clamp-2">
                  {brand?.name || "Unnamed Brand"}
                </span>
              </Link>
            ))}
          </div>
          {totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
              <p className="text-sm text-gray-600">
                Showing {(page - 1) * pageSize + 1}-
                {Math.min(page * pageSize, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm font-semibold text-gray-700">
                  {page}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() =>
                    setPage((prev) => Math.min(totalPages, prev + 1))
                  }
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
