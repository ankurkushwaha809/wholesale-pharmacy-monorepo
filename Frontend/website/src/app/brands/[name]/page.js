import React from "react";
import { getBrands, getProducts } from "@/api";
import { normalizeProducts, slugify } from "@/utils/product";
import BrandDetailClient from "./BrandDetailClient";

async function getBrandData(slug) {
  try {
    const brandRes = await getBrands();
    const brandList = brandRes?.data ?? (Array.isArray(brandRes) ? brandRes : []);
    const brand = brandList.find((b) => slugify(b?.name || "") === slug);

    if (!brand) return null;

    const productRes = await getProducts({ brand: brand.name, limit: 20 });
    const productList = Array.isArray(productRes?.products)
      ? productRes.products
      : Array.isArray(productRes)
        ? productRes
        : (productRes?.data ?? []);

    return {
      brandName: brand.name,
      products: normalizeProducts(productList),
      total: Number(productRes?.total) || productList.length || 0,
    };
  } catch (err) {
    console.error("Error fetching brand data for SEO:", err);
    return null;
  }
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const { name: slug } = resolvedParams;
  const brandData = await getBrandData(slug);

  const brandName = brandData?.brandName || decodeURIComponent(slug).replace(/-/g, " ");
  const title = `Medicines from ${brandName} | Authentic Wholesale Prices | KureMedi`;
  const description = `Explore the complete catalog of pharmaceutical products from ${brandName}. Buy genuine medicines at best B2B rates with KureMedi's reliable supply chain.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function BrandPage({ params }) {
  const resolvedParams = await params;
  const { name: slug } = resolvedParams;
  const brandData = await getBrandData(slug);

  return (
    <BrandDetailClient
      initialBrandName={brandData?.brandName}
      initialProducts={brandData?.products}
      initialTotal={brandData?.total}
    />
  );
}
