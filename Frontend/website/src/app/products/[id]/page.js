import React from "react";
import { getProductById, getProducts } from "@/api";
import { getProductSlug, normalizeProduct, parseProductSlugOrId, slugify } from "@/utils/product";
import ProductDetailClient from "./ProductDetailClient";

const isMongoId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);

async function getProductData(slugOrId) {
  try {
    const { id } = parseProductSlugOrId(slugOrId);
    const effectiveId = id || (isMongoId(slugOrId) ? slugOrId : null);

    if (effectiveId) {
      const data = await getProductById(effectiveId);
      return normalizeProduct(data);
    }

    // Fallback: search by slug if not a direct ID
    const res = await getProducts();
    const list = Array.isArray(res) ? res : res?.data ?? [];
    const name = decodeURIComponent(slugOrId).replace(/-/g, " ");
    const found = list.find(
      (item) =>
        slugify(item.productName || item.name || "") === slugOrId ||
        getProductSlug(item) === slugOrId ||
        (item.productName || item.name || "").toLowerCase() === name.toLowerCase()
    );
    return found ? normalizeProduct(found) : null;
  } catch (err) {
    console.error("Error fetching product for SEO:", err);
    return null;
  }
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const { id: slugOrId } = resolvedParams;
  const product = await getProductData(slugOrId);

  if (!product) {
    return {
      title: "Product Not Found | KureMedi",
      description: "The requested medical product could not be found.",
    };
  }

  const title = `${product.name} | Buy at Best Wholesale Price | KureMedi`;
  const description = `Order ${product.name} ${product.brand ? `by ${product.brand}` : ""}. Genuine pharmaceutical products, high-quality healthcare solutions, and fast delivery at KureMedi.`;
  const imageUrl = product.image || "/og-image.png";

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [imageUrl],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function ProductPage({ params }) {
  const resolvedParams = await params;
  const { id: slugOrId } = resolvedParams;
  const product = await getProductData(slugOrId);

  const jsonLd = product ? {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": product.name,
    "image": product.image,
    "description": product.description || `Buy ${product.name} at KureMedi`,
    "sku": product.hsnCode || product._id,
    "brand": {
      "@type": "Brand",
      "name": product.brand || "KureMedi"
    },
    "offers": {
      "@type": "Offer",
      "url": `https://www.kuremedi.com/products/${slugOrId}`,
      "priceCurrency": "INR",
      "price": product.sellingPrice,
      "availability": product.stockQuantity > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock"
    }
  } : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <ProductDetailClient initialProduct={product} />
    </>
  );
}
