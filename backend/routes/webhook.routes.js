import express from "express";
import { handleShiprocketDeliveredWebhook, handleShiprocketWebhook } from "../controllers/order.controller.js";
import { validateShiprocketWebhook } from "../middleware/validateShiprocketWebhook.js";

const router = express.Router();

router.post("/shipping", validateShiprocketWebhook, handleShiprocketWebhook);
router.get("/shipping", (req, res) => res.status(200).json({ message: "Webhook endpoint is reachable" }));
router.post("/shipping/delivered", validateShiprocketWebhook, handleShiprocketDeliveredWebhook);
router.post("/update-status/v1", validateShiprocketWebhook, handleShiprocketWebhook);
router.get("/update-status/v1", (req, res) => res.status(200).json({ message: "Webhook endpoint is reachable" }));
router.post("/shiprocket", validateShiprocketWebhook, handleShiprocketWebhook);
router.post("/shiprocket/delivered", validateShiprocketWebhook, handleShiprocketDeliveredWebhook);

export default router;
