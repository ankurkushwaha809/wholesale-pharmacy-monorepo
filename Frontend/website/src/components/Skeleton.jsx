"use client";

import React from "react";

const baseClass = "skeleton-shimmer rounded";

/** Single line placeholder */
export function SkeletonLine({ className = "h-4" }) {
  return <div className={`${baseClass} ${className}`} />;
}

/** Circle (e.g. category avatar) */
export function SkeletonCircle({ size = "w-16 h-16" }) {
  return <div className={`${baseClass} ${size} rounded-full`} />;
}

/** Card: large rounded block (image) + two text lines - like the reference image */
export function SkeletonCard({
  imageClass = "h-32 md:h-40",
  line1Class = "h-4 w-3/4",
  line2Class = "h-3 w-1/2",
}) {
  return (
    <div className="min-w-40 md:min-w-60 shrink-0 rounded-2xl border border-cyan-100/80 bg-white/85 p-3 shadow-[0_10px_24px_rgba(23,84,140,0.08)]">
      <div className={`${baseClass} mb-4 w-full ${imageClass} rounded-xl`} />
      <div className="space-y-2">
        <div className={`${baseClass} ${line1Class}`} />
        <div className={`${baseClass} ${line2Class}`} />
      </div>
    </div>
  );
}

/** Banner placeholder */
export function SkeletonBanner({ className = "h-40 md:h-64" }) {
  return (
    <div
      className={`w-full overflow-hidden rounded-3xl border border-cyan-100/70 shadow-[0_14px_36px_rgba(7,59,118,0.15)] ${className}`}
    >
      <div className={`${baseClass} h-full w-full rounded-none`} />
    </div>
  );
}

/** Section title + optional "View all" line */
export function SkeletonSectionTitle() {
  return (
    <div className="flex justify-between items-center mb-6">
      <div className={`${baseClass} h-6 w-32 rounded-lg`} />
      <div className={`${baseClass} h-8 w-24 rounded-full`} />
    </div>
  );
}

/** Row of product skeleton cards (for carousel) */
export function SkeletonProductRow({ count = 5 }) {
  return (
    <div className="flex gap-4 overflow-hidden pb-4">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

/** Row of category circles */
export function SkeletonCategoryRow({ count = 8 }) {
  return (
    <div className="grid grid-cols-4 md:grid-cols-8 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col items-center text-center">
          <SkeletonCircle size="w-16 h-16 md:w-20 md:h-20" />
          <div className={`${baseClass} h-3 w-12 mt-2`} />
        </div>
      ))}
    </div>
  );
}

/** Category grid for "all categories" page (3/6/8 cols) */
export function SkeletonCategoryGrid({ count = 12 }) {
  return (
    <div className="grid grid-cols-3 md:grid-cols-6 lg:grid-cols-8 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col items-center text-center">
          <SkeletonCircle size="w-20 h-20 md:w-24 md:h-24" />
          <div className={`${baseClass} h-3 w-14 mt-3`} />
        </div>
      ))}
    </div>
  );
}

/** Product grid (2/4/5 cols) for brand/category detail pages */
export function SkeletonProductGrid({ count = 10 }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 justify-items-center">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="w-full max-w-64 rounded-2xl border border-cyan-100/80 bg-white/85 p-4 shadow-[0_10px_24px_rgba(23,84,140,0.08)]"
        >
          <div className={`${baseClass} w-full h-24 rounded-xl mb-3`} />
          <div className={`${baseClass} h-4 w-16 mb-2`} />
          <div className={`${baseClass} h-3 w-full mb-1`} />
          <div className={`${baseClass} h-3 w-3/4 mb-3`} />
          <div className={`${baseClass} h-9 w-full rounded-lg`} />
        </div>
      ))}
    </div>
  );
}

/** Row of brand cards (logo box + line) */
export function SkeletonBrandRow({ count = 4 }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col items-center rounded-xl border border-cyan-100/80 bg-white/85 p-4"
        >
          <div className={`${baseClass} mb-2 h-12 w-full rounded`} />
          <div className={`${baseClass} h-3 w-16 rounded`} />
        </div>
      ))}
    </div>
  );
}

/** Homepage quick search + trusted brands block */
export function SkeletonQuickSearchPanel() {
  return (
    <section className="overflow-hidden rounded-4xl border border-cyan-100/90 bg-[linear-gradient(180deg,#eff9ff_0%,#e6f3ff_100%)] shadow-[0_16px_40px_rgba(13,101,160,0.12)]">
      <div className="border-b border-cyan-50 px-4 py-4 md:px-6 md:py-5">
        <div className={`${baseClass} h-3 w-32 rounded mb-3`} />
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className={`${baseClass} h-10 w-72 max-w-full rounded-xl`} />
          <div className={`${baseClass} h-4 w-64 max-w-full rounded`} />
        </div>
      </div>

      <div className="px-4 py-4 md:px-6 md:py-5">
        <div className="rounded-full border border-cyan-100 bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(26,128,177,0.12)]">
          <div className={`${baseClass} h-11 w-full rounded-full`} />
        </div>
      </div>

      <div className="border-t border-cyan-50 px-4 pb-5 md:px-6 md:pb-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className={`${baseClass} h-3 w-28 rounded`} />
            <div className={`${baseClass} h-6 w-36 rounded-lg`} />
          </div>
          <div className={`${baseClass} h-9 w-24 rounded-full`} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-cyan-100 bg-white/82 p-3"
            >
              <div className={`${baseClass} h-4 w-3/4 rounded mb-2`} />
              <div className={`${baseClass} h-3 w-1/2 rounded`} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default {
  SkeletonLine,
  SkeletonCircle,
  SkeletonCard,
  SkeletonBanner,
  SkeletonSectionTitle,
  SkeletonProductRow,
  SkeletonCategoryRow,
  SkeletonBrandRow,
  SkeletonQuickSearchPanel,
};
