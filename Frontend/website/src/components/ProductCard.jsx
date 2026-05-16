"use client";

import React from "react";
import { Bookmark, BookmarkCheck, Plus, Minus, Globe } from "lucide-react";
import Link from "next/link";
import { getProductSlug } from "@/utils/product";

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** Safely extract a plain string name from a brand/category that may be an object */
const toNameString = (val) => {
  if (!val) return null;
  if (typeof val === "string") return val.trim() || null;
  if (typeof val === "object" && val.name)
    return String(val.name).trim() || null;
  return null;
};

export const ProductCard = ({
  product,
  cartItem,
  wished,
  onAdd,
  onUpdateQty,
  onToggleWishlist,
  imageUrl,
  showBadge = false,
  badgeText = "",
  ranking = null,
}) => {
  const outOfStock = (product.stockQuantity ?? 1) <= 0;
  const productName = product.productName || product.name || "Product";
  const brandOrCategory =
    toNameString(product.brandName) ||
    toNameString(product.brand) ||
    toNameString(product.category) ||
    toNameString(product.categoryName) ||
    null;
  // sellingPrice = the original/MRP price (shown as strikethrough)
  // discountedPrice = the final price customer pays (shown prominently)
  const sellingPrice = product.sellingPrice || product.price || 0;
  const discountedPrice =
    product.discountPercent > 0
      ? sellingPrice * (1 - product.discountPercent / 100)
      : null;

  return (
    <div className="product-card-wrap">
      {/* Image Section */}
      <Link
        href={`/products/${getProductSlug(product)}`}
        className="product-card-img-link"
        aria-label={`View ${productName}`}
      >
        {showBadge && badgeText && (
          <span className="product-card-badge">{badgeText}</span>
        )}

        {/* Ranking Badge */}
        {ranking && (
          <span className={`product-card-rank ${ranking <= 3 ? `product-card-rank-${ranking}` : ""}`}>
            #{ranking} Bestseller
          </span>
        )}

        {typeof imageUrl === "string" && imageUrl.trim() !== "" ? (
          <img src={imageUrl} alt={`${productName} ${brandOrCategory ? `by ${brandOrCategory}` : ""}`} className="product-card-img" loading="lazy" />
        ) : (
          <div className="product-card-img-placeholder">
            <svg
              className="w-14 h-14 text-slate-300"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
        )}
      </Link>

      {/* Info Section */}
      <div className="product-card-body">
        {/* Product Name */}
        <Link
          href={`/products/${getProductSlug(product)}`}
          className="product-card-name-link"
        >
          <h3 className="product-card-name">{productName}</h3>
        </Link>

        {/* Price Row */}
        <div className="product-card-price-row">
          {/* Show discounted price prominently; fall back to sellingPrice if no discount */}
          <span className="product-card-price">
            {formatMoney(discountedPrice ?? sellingPrice)}
          </span>
          {/* Original selling price with strikethrough */}
          {discountedPrice && (
            <span className="product-card-mrp">
              {formatMoney(sellingPrice)}
            </span>
          )}
          {product.packSize && (
            <span className="product-card-unit">/{product.packSize}</span>
          )}
        </div>

        {/* Brand / Category */}
        {brandOrCategory && (
          <div className="product-card-meta">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>{brandOrCategory}</span>
          </div>
        )}

        {/* Low Stock Warning */}
        {Number(product.stockQuantity ?? 0) > 0 &&
          Number(product.stockQuantity ?? 0) <= 20 && (
            <p className="product-card-lowstock">
              Only {product.stockQuantity} left
            </p>
          )}

        {/* Action Buttons */}
        <div className="product-card-actions">
          {cartItem ? (
            <div className="product-card-qty">
              <button
                onClick={() =>
                  onUpdateQty?.(
                    product._id,
                    cartItem.qty - (product.minOrderQty || 1),
                  )
                }
                className="product-card-qty-btn"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="product-card-qty-num">{cartItem.qty}</span>
              <button
                onClick={() =>
                  onUpdateQty?.(
                    product._id,
                    cartItem.qty + (product.minOrderQty || 1),
                  )
                }
                disabled={cartItem.qty >= product.stockQuantity}
                className="product-card-qty-btn"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => onAdd?.(product)}
              disabled={outOfStock}
              className={`product-card-add-btn ${outOfStock ? "product-card-add-btn--disabled" : ""}`}
              aria-label={outOfStock ? "Out of stock" : "Add to cart"}
            >
              {outOfStock ? "Out of Stock" : "Add to cart"}
            </button>
          )}

          {/* Wishlist / Bookmark Button */}
          <button
            onClick={() => onToggleWishlist?.(product)}
            className={`product-card-wish-btn ${wished ? "product-card-wish-btn--active" : ""}`}
            aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
          >
            {wished ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
