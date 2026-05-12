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
  prepareDispatch,
  placeOrder,
  getMyOrders,
  getAllOrders,
  getOrderTracking,
  trackShipmentByAwb,
  updateOrderStatus,
  updateBulkOrderStatus,
  checkServiceability,
} from "../controllers/order.controller.js";
import { cancelMyOrder, cancelMyOrderItem, cancelMyOrderPreview } from "../controllers/payment.controller.js";

const router = express.Router();

// COD: Place order directly (creates order, reduces stock, clears cart)
router.post("/", protect, authorizeRoles("user", "vendor"), requireKycApproved, placeOrder);
router.get("/my", protect, authorizeRoles("user", "vendor"), getMyOrders);
router.get("/all", protect, authorizeRoles("admin"), getAllOrders);
router.get("/serviceability/:pincode", checkServiceability);
router.get("/track/:awb", trackShipmentByAwb);
router.get("/:orderId/tracking", protect, authorizeRoles("user", "vendor"), getOrderTracking);
router.post("/:orderId/prepare-dispatch", protect, authorizeRoles("admin"), prepareDispatch);
router.post("/:orderId/dispatch", protect, authorizeRoles("admin"), dispatchOrder);
router.put(
  "/:orderId/status",
  protect,
  authorizeRoles("admin"),
  updateOrderStatus
);
router.put("/bulk-status", protect, authorizeRoles("admin"), updateBulkOrderStatus);
router.get("/:orderId/cancel-preview", protect, authorizeRoles("user", "vendor"), cancelMyOrderPreview);
router.post("/:orderId/cancel", protect, authorizeRoles("user", "vendor"), cancelMyOrder);
router.post("/:orderId/items/:productId/cancel", protect, authorizeRoles("user", "vendor"), cancelMyOrderItem);

export default router;
