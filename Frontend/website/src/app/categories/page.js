"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useAppContext } from "@/context/context";
import { getCategorySlug } from "@/utils/product";
import { SkeletonCategoryGrid } from "@/components/Skeleton";

export default function CategoriesPage() {
  const { getCategories, getImageUrl } = useAppContext();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(24);

  useEffect(() => {
    setLoading(true);
    getCategories()
      .then((res) => {
        const list = res?.data ?? (Array.isArray(res) ? res : []);
        setCategories(list);
        setPage(1);
      })
      .catch(() => setCategories([]))
      .finally(() => setLoading(false));
  }, [getCategories]);

  const total = categories.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const visibleCategories = categories.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Categories</h1>

      {loading ? (
        <>
          <div className="animate-pulse bg-gray-200 rounded h-8 w-56 mb-6" />
          <SkeletonCategoryGrid count={12} />
        </>
      ) : categories.length === 0 ? (
        <div className="flex justify-center items-center py-20">
          <p className="text-gray-500">No categories found.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 md:grid-cols-6 lg:grid-cols-8 gap-6">
            {visibleCategories.map((cat, i) => (
              <Link
                key={cat._id || `${page}-${i}`}
                href={`/categories/${getCategorySlug(cat)}`}
                className="flex flex-col items-center text-center group cursor-pointer"
              >
                <div className="w-20 h-20 md:w-24 md:h-24 rounded-full bg-linear-to-br from-teal-50 to-teal-100 flex items-center justify-center overflow-hidden mb-3 border-2 border-gray-100 group-hover:border-teal-300 group-hover:shadow-lg transition-all">
                  <img
                    src={getImageUrl(cat?.image)}
                    alt={cat?.name || "Category"}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.src =
                        "https://placehold.co/100x100?text=No+Image";
                    }}
                  />
                </div>
                <span className="text-xs md:text-sm font-medium text-gray-700 group-hover:text-teal-700 transition-colors line-clamp-2 w-full">
                  {cat?.name || "Unnamed"}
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
