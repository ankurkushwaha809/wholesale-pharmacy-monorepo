import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import GeneralAuditLog from "../models/GeneralAuditLog.js";

const router = express.Router();

// GET /api/history/deletes
// Admin only: Get delete history for products, categories, brands
router.get("/deletes", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { entityType, limit = 50, skip = 0 } = req.query;
    const filter = {};
    if (entityType && ["product", "category", "brand"].includes(entityType)) {
      filter.entityType = entityType;
    }
    const logs = await GeneralAuditLog.find(filter)
      .sort({ deletedAt: -1 })
      .skip(Number(skip))
      .limit(Number(limit))
      .lean();
    res.json({ success: true, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || "Server error" });
  }
});

export default router;
