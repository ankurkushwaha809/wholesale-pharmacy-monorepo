import express from "express";
import {
  createBrand,
  getAllBrands,
  updateBrand,
  deleteBrand,
} from "../controllers/brand.controller.js";
import { brandUpload } from "../middleware/brandUpload.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

// CREATE (form-data or JSON; use brandUpload.single("logo") to parse form-data)
router.post("/", protect, authorizeRoles("admin"), brandUpload.single("logo"), createBrand);

// READ
router.get("/", getAllBrands);

// UPDATE
router.put("/:id", protect, authorizeRoles("admin"), brandUpload.single("logo"), updateBrand);

// DELETE
router.delete("/:id", protect, authorizeRoles("admin"), deleteBrand);

export default router;

