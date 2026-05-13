import express from "express";
import { handleShiprocketDeliveredWebhook, handleShiprocketWebhook } from "../controllers/order.controller.js";
import { validateShiprocketWebhook } from "../middleware/validateShiprocketWebhook.js";

const router = express.Router();

router.post("/shipping", validateShiprocketWebhook, handleShiprocketWebhook);
router.post("/shipping/delivered", validateShiprocketWebhook, handleShiprocketDeliveredWebhook);
router.post("/shiprocket", validateShiprocketWebhook, handleShiprocketWebhook);
router.post("/shiprocket/delivered", validateShiprocketWebhook, handleShiprocketDeliveredWebhook);

export default router;
