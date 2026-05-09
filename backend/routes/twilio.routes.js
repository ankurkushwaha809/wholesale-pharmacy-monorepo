import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import * as twilioController from "../controllers/twilio.controller.js";

const router = express.Router();

// All Twilio routes require admin authorization
router.use(protect);
router.use(authorizeRoles("admin"));

router.get("/overview", twilioController.getAccountOverview);
router.get("/logs/sms", twilioController.getSmsLogs);
router.get("/logs/calls", twilioController.getCallLogs);

export default router;
