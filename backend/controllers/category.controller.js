import GeneralAuditLog from "../models/GeneralAuditLog.js";
import Category from "../model/Category.js";
import { uploadImageToCloudinary } from "../utils/cloudinaryUpload.js";
import { getCachedValue, invalidateCache, setCachedValue } from "../utils/responseCache.js";

// --------------------
// CREATE CATEGORY
// --------------------
export const createCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res
        .status(400)
        .json({ success: false, message: "Category name is required" });
    }

    const exists = await Category.findOne({ name: name.trim() });
    if (exists) {
      return res
        .status(400)
        .json({ success: false, message: "Category already exists" });
    }

    const image = req.file
      ? await uploadImageToCloudinary(req.file, { folder: "lucent/categories" })
      : null;

    const category = await Category.create({
      name: name.trim(),
      description,
      image,
    });

    invalidateCache("categories:");

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      category,
    });
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: "Server error" });
  }
};

// --------------------
// GET ALL CATEGORIES
// --------------------
export const getAllCategories = async (req, res) => {
  try {
    const cacheKey = "categories:all";
    const cached = getCachedValue(cacheKey);
    if (cached) return res.json(cached);

    const categories = await Category.find().sort({ createdAt: -1 }).lean();
    const payload = { success: true, data: categories };
    setCachedValue(cacheKey, payload, 5 * 60 * 1000);

    res.json(payload);
  } catch (error) {
    res
      .status(500)
      .json({ success: false, message: error.message || "Server error" });
  }
};

// --------------------
// UPDATE CATEGORY
// --------------------
export const updateCategory = async (req, res) => {
  try {
    const { name, description, isActive } = req.body;

    const categoryId = String(req.params.id || "").trim();
    if (!categoryId) {
      return res.status(400).json({ success: false, message: "Invalid category ID" });
    }

    const category = await Category.findById(categoryId);

    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return res.status(400).json({ success: false, message: "Category name is required" });
      category.name = trimmed;
    }
    if (description !== undefined) category.description = description;
    if (isActive !== undefined) category.isActive = isActive;

    // ✅ new image uploaded
    if (req.file) {
      category.image = await uploadImageToCloudinary(req.file, {
        folder: "lucent/categories",
      });
    }

    await category.save();
    invalidateCache("categories:");

    res.json({
      success: true,
      message: "Category updated successfully",
      category,
    });
  } catch (error) {
    console.error("❌ Update category error:", error.message);
    res
      .status(500)
      .json({ success: false, message: error.message || "Server error" });
  }
};

// --------------------
// DELETE CATEGORY
// --------------------
export const deleteCategory = async (req, res) => {
  try {
    const categoryId = String(req.params.id || "").trim();
    
    if (!categoryId) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid category ID" });
    }

    const category = await Category.findById(categoryId);

    if (!category) {
      return res
        .status(404)
        .json({ success: false, message: "Category not found" });
    }

    if (!category.isActive) {
      return res.json({
        success: true,
        message: "Category is already inactive",
        category,
      });
    }

    category.isActive = false;
    await category.save();
    // Log to GeneralAuditLog
    await GeneralAuditLog.create({
      entityType: "category",
      entityId: category._id,
      entityName: category.name,
      action: "delete",
      deletedBy: req.user?._id,
      deletedByName: req.user?.name || req.user?.email || "",
      details: { reason: "deactivated via admin panel" },
    });
    invalidateCache("categories:");

    res.json({
      success: true,
      message: "Category deactivated successfully",
      category,
    });
  } catch (error) {
    console.error("❌ Delete category error:", error.message);
    res
      .status(500)
      .json({ success: false, message: error.message || "Server error" });
  }
};
