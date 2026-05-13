import { getBrands, getProducts } from "@/api";
import { getProductSlug, slugify } from "@/utils/product";

export default async function sitemap() {
  const baseUrl = "https://www.kuremedi.com";

  // 1. Fetch all products and brands
  let products = [];
  let brands = [];

  try {
    const prodRes = await getProducts();
    products = Array.isArray(prodRes) ? prodRes : prodRes?.products ?? prodRes?.data ?? [];
    
    const brandRes = await getBrands();
    brands = Array.isArray(brandRes) ? brandRes : brandRes?.data ?? [];
  } catch (error) {
    console.error("Sitemap generation error:", error);
  }

  // 2. Static routes
  const staticRoutes = [
    "",
    "/products",
    "/brands",
    "/cart",
    "/login",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: route === "" ? 1 : 0.8,
  }));

  // 3. Dynamic Product routes
  const productRoutes = products.map((product) => ({
    url: `${baseUrl}/products/${getProductSlug(product)}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  // 4. Dynamic Brand routes
  const brandRoutes = brands.map((brand) => ({
    url: `${baseUrl}/brands/${slugify(brand.name)}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [...staticRoutes, ...productRoutes, ...brandRoutes];
}
