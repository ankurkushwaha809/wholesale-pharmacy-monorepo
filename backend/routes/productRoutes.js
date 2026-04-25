import express from "express";
import Product from "../model/Product.js";
import { productUpload } from "../middleware/productUpload.js";
import { createProduct, bulkImportProducts } from "../controllers/product.controller.js";
import { calculateUnitPricing } from "../utils/pricing.js";
import { getCachedValue, invalidateCache, setCachedValue } from "../utils/responseCache.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

const attachPricing = (productDoc) => {
  const product = productDoc?.toObject ? productDoc.toObject() : productDoc;
  if (!product) return product;

  const pricing = calculateUnitPricing({
    sellingPrice: product.sellingPrice,
    discountPercent: product.discountPercent,
    gstPercent: product.gstPercent,
    gstMode: product.gstMode,
  });

  return {
    ...product,
    price: pricing.finalSellingPrice,
    finalSellingPrice: pricing.finalSellingPrice,
    discountedSellingPrice: pricing.discountedSellingPrice,
    gstAmount: pricing.gstAmount,
    gstMode: pricing.gstMode,
    pricing,
  };
};

// ➕ CREATE Product (with optional multiple images via form-data)
router.post(
  "/",
  protect,
  authorizeRoles("admin"),
  productUpload.array("productImages", 6),
  createProduct
);

// ✏️ UPDATE Product (with optional multiple images via form-data)
router.put(
  "/:id",
  protect,
  authorizeRoles("admin"),
  productUpload.array("productImages", 6),
  createProduct
);

// 📤 BULK IMPORT Products (JSON body: { products: [...] })
router.post("/bulk", protect, authorizeRoles("admin"), bulkImportProducts);

// 📖 READ All Products (populate category & brand). Query: ?category=name|?categoryId=id|?brand=name|?brandId=id
router.get("/", async (req, res) => {
  try {
    const { category, categoryId, brand, brandId, search } = req.query;
    const hasPagination = req.query.limit != null || req.query.skip != null;
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 24, 60));
    const skip = Math.max(0, Number(req.query.skip) || 0);
    const filter = {};

    // Website-facing default: only active products
    filter.isActive = true;

    if (search && typeof search === "string" && search.trim()) {
      filter.productName = { $regex: search.trim(), $options: "i" };
    }

    if (categoryId) {
      filter.category = categoryId;
    } else if (category && typeof category === "string") {
      const Category = (await import("../model/Category.js")).default;
      const cat = await Category.findOne({ name: { $regex: new RegExp(`^${category.trim()}$`, "i") } });
      if (cat) filter.category = cat._id;
    }

    if (brandId) {
      filter.brand = brandId;
    } else if (brand && typeof brand === "string") {
      const Brand = (await import("../model/Brand.js")).default;
      const b = await Brand.findOne({ name: { $regex: new RegExp(`^${brand.trim()}$`, "i") } });
      if (b) filter.brand = b._id;
    }

    const cacheKey = hasPagination
      ? `products:list:${JSON.stringify({ category, categoryId, brand, brandId, search, activeOnly: true, limit, skip })}`
      : `products:list:${JSON.stringify({ category, categoryId, brand, brandId, search, activeOnly: true })}`;

    const cached = getCachedValue(cacheKey);
    if (cached) return res.json(cached);

    const query = Product.find(filter)
      .populate("category", "name description image")
      .populate("brand", "name logo")
      .sort({ createdAt: -1 });

    if (hasPagination) {
      const total = await Product.countDocuments(filter);
      const products = await query.skip(skip).limit(limit).lean();
      const payload = { total, products: products.map((p) => attachPricing(p)) };
      setCachedValue(cacheKey, payload, 60 * 1000);
      return res.json(payload);
    }

    const products = await query.lean();
    const payload = products.map((p) => attachPricing(p));
    setCachedValue(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 📖 READ All Products for Admin (includes inactive)
router.get("/admin/all", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const products = await Product.find({})
      .populate("category", "name description image")
      .populate("brand", "name logo")
      .sort({ createdAt: -1 })
      .lean();

    const payload = products.map((p) => attachPricing(p));
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

/** Slugify for URL lookup - must match frontend slugify */
function slugify(str) {
  if (!str || typeof str !== "string") return "";
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "product";
}

// 📖 READ Single Product by id OR slug (populate category & brand)
router.get("/:id", async (req, res) => {
  try {
    const param = req.params.id;
    const isObjectId = /^[a-fA-F0-9]{24}$/.test(param);
    let product;
    const cacheKey = `products:item:${param}`;
    const cached = getCachedValue(cacheKey);
    if (cached) return res.json(cached);

    if (isObjectId) {
      product = await Product.findById(param)
        .populate("category", "name description image")
        .populate("brand", "name logo")
        .lean();
    } else {
      const all = await Product.find()
        .populate("category", "name description image")
        .populate("brand", "name logo")
        .lean();
      product = all.find((p) => slugify(p.productName) === param) || null;
    }

    if (!product) return res.status(404).json({ message: "Product not found" });

    const payload = attachPricing(product);
    setCachedValue(cacheKey, payload, 60 * 1000);
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ❌ DELETE Product
router.delete("/:id", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product)
      return res.status(404).json({ message: "Product not found" });

    if (!product.isActive) {
      await Product.findByIdAndDelete(req.params.id);
      invalidateCache("products:");
      return res.json({
        message: "Product permanently deleted successfully",
      });
    }

    product.isActive = false;
    await product.save();

    invalidateCache("products:");

    res.json({
      message: "Product deactivated successfully",
      product,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
