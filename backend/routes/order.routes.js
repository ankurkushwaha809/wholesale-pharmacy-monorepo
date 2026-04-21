/**
 * ORDER FLOW:
 * ─────────────────────────────────────────────────────────────────────────
 * 1. COD (Cash on Delivery):
 *    POST /api/orders (placeOrder) → creates order, reduces stock, clears cart
 *
 * 2. ONLINE PAYMENT (Razorpay):
 *    a) POST /api/payment/create-order → creates unpaid order (PLACED), returns Razorpay orderId
 *    b) Client opens Razorpay checkout, user pays
 *    c) POST /api/payment/verify-payment → verifies signature, marks payment paid, keeps status PLACED
 *    d) Admin moves PLACED -> CONFIRMED -> DISPATCHED (Shiprocket charge starts here) -> DELIVERED
 *
 * 3. ADMIN:
 *    GET /api/payment/orders → list all orders
 *    PUT /api/payment/update-status → update order status
 */
import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles, requireKycApproved } from "../middleware/authorize.js";
import {
  dispatchOrder,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderTracking,
  trackShipmentByAwb,
  updateOrderStatus,
} from "../controllers/order.controller.js";

const router = express.Router();

// Diagnostic: Count all orders in database (admin only)
router.get("/diagnostic/order-count", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const Order = (await import("../models/order.model.js")).default;
    const totalOrders = await Order.countDocuments({});
    const allUsers = await Order.distinct("user");
    const ordersForUser = await Order.countDocuments({ user: req.user._id });
    res.json({
      totalOrdersInDB: totalOrders,
      uniqueUsersWithOrders: allUsers.length,
      ordersForCurrentUser: ordersForUser,
      currentUserId: String(req.user._id),
      currentUserEmail: req.user.email,
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// COD: Place order directly (creates order, reduces stock, clears cart)
router.post("/", protect, authorizeRoles("user", "vendor"), requireKycApproved, placeOrder);
router.get("/my", protect, authorizeRoles("user", "vendor"), getMyOrders);
router.get("/all", protect, authorizeRoles("admin"), getAllOrders);
router.get("/track/:awb", trackShipmentByAwb);
router.get("/:orderId/tracking", protect, authorizeRoles("user", "vendor"), getOrderTracking);
router.post("/:orderId/dispatch", protect, authorizeRoles("admin"), dispatchOrder);
router.put(
  "/:orderId/status",
  protect,
  authorizeRoles("admin"),
  updateOrderStatus
);

export default router;
