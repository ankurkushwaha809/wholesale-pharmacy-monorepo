import express from "express";
import {
  createCategory,
  getAllCategories,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller.js";
import { categoryUpload } from "../middleware/categoryUpload.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

// CREATE
router.post(
  "/",
  protect,
  authorizeRoles("admin"),
  categoryUpload.single("image"),
  createCategory,
);

// READ
router.get("/", getAllCategories);

// UPDATE
router.put(
  "/:id",
  protect,
  authorizeRoles("admin"),
  categoryUpload.single("image"),
  updateCategory,
);

// DELETE
router.delete("/:id", protect, authorizeRoles("admin"), deleteCategory);

export default router;
