import express from "express";
import { handleShiprocketDeliveredWebhook, handleShiprocketWebhook } from "../controllers/order.controller.js";
import { validateShiprocketWebhook } from "../middleware/validateShiprocketWebhook.js";

const router = express.Router();

router.post("/shipping", handleShiprocketWebhook);
router.post("/shipping/delivered", handleShiprocketDeliveredWebhook);
router.post("/update-status/v1", handleShiprocketWebhook);
router.post("/shiprocket", handleShiprocketWebhook);
router.post("/shiprocket/delivered", handleShiprocketDeliveredWebhook);

export default router;
