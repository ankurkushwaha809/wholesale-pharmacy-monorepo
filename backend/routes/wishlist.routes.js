import express from "express";
import { protect } from "../middleware/protect.js";
import Wishlist from "../model/Wishlist.js";
import mongoose from "mongoose";

const normalizeId = (id) => {
  if (!id) return null;
  if (typeof id === "string") return id.trim();
  if (id.buffer && typeof id.buffer === "object") {
    const buf = id.buffer;
    const keys = Object.keys(buf).map(Number).sort((a,b)=>a-b);
    return keys.map(k => ('0' + buf[k].toString(16)).slice(-2)).join('');
  }
  if (id instanceof mongoose.Types.ObjectId) return id.toString();
  return String(id).trim();
};

const router = express.Router();

// @desc    Get user wishlist
// @route   GET /api/wishlist
// @access  Private
router.get("/", protect, async (req, res) => {
  try {
    let wishlist = await Wishlist.findOne({ user: req.user._id }).populate({
      path: "products",
      select: "productName sellingPrice finalSellingPrice productImages packSize stockQuantity",
    });

    if (!wishlist) {
      wishlist = await Wishlist.create({ user: req.user._id, products: [] });
    }

    res.json({ success: true, data: wishlist.products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Toggle product in wishlist
// @route   POST /api/wishlist/toggle
// @access  Private
router.post("/toggle", protect, async (req, res) => {
  try {
    const { productId: rawId } = req.body;
    const productId = normalizeId(rawId);
    if (!productId) {
      return res.status(400).json({ success: false, message: "Product ID required" });
    }

    // Atomic Toggle Logic
    const existing = await Wishlist.findOne({ user: req.user._id, products: productId });
    let isAdded = false;

    if (existing) {
      await Wishlist.updateOne(
        { user: req.user._id },
        { $pull: { products: productId } }
      );
      isAdded = false;
    } else {
      await Wishlist.updateOne(
        { user: req.user._id },
        { $addToSet: { products: productId } },
        { upsert: true }
      );
      isAdded = true;
    }

    res.json({
      success: true,
      message: isAdded ? "Added to wishlist" : "Removed from wishlist",
      isAdded,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Clear wishlist
// @route   DELETE /api/wishlist/clear
// @access  Private
router.delete("/clear", protect, async (req, res) => {
  try {
    await Wishlist.findOneAndUpdate(
      { user: req.user._id },
      { $set: { products: [] } },
      { upsert: true }
    );
    res.json({ success: true, message: "Wishlist cleared" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;
