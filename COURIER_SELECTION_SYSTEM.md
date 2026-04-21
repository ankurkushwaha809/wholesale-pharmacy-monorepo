# Automated Courier Selection System - Complete Guide

## Overview

A production-ready automated courier selection system that integrates with Shiprocket API to intelligently select the best courier for each order based on cost, rating, and delivery time.

**Key Features:**
- ✅ Automatic courier selection when admin clicks "Dispatch"
- ✅ Intelligent selection logic: lowest rate, then highest rating
- ✅ EDD (Estimated Delivery Date) calculation
- ✅ Manual courier override for admins
- ✅ Complete error handling & retry logic
- ✅ Scalable & modular architecture
- ✅ Production-ready logging

---

## Architecture

### 1. **Backend Service** (`backend/services/courierSelection.service.js`)

Core service with pure logic - no dependencies on Express, Mongoose, or Controllers.

#### Key Functions:

**`getAvailableCouriers(params)`**
- Calls Shiprocket serviceability API
- Returns all available couriers for a route + weight combination
- **Parameters:**
  - `origin_pincode`: Pickup location (default from env)
  - `destination_pincode`: Delivery pincode (from order)
  - `weight`: Total order weight in kg
  - `cod`: "0" for prepaid, "1" for COD
- **Returns:** Array of courier objects with rate, rating, delivery_days, etc.

**`selectBestCourier(couriers, options)`**
- Pure selection algorithm
- Sorting logic: By rate (ascending), then rating (descending)
- **Selection Logic:**
  1. Filter couriers by minimum rating (default 0)
  2. Check for preferred couriers first
  3. Sort by rate (lowest first)
  4. If tied on rate, sort by rating (highest first)
  5. Return first (best) option
- **Returns:** Best courier object or null

**`calculateEDD(deliveryDays, orderDate)`**
- Calculates Estimated Delivery Date
- Formula: `EDD = OrderDate + (DeliveryDays - 1)`
- Excludes weekends *(future enhancement)*
- **Returns:** Date object

**`selectCourierForOrder(order, originPincode, options)`**
- Complete workflow combining all above functions
- Handles errors with retry logic
- **Returns:** Result object with selected courier + metadata

**`retryCourierSelection(order, previousSelection, options)`**
- Retry with relaxed constraints if first attempt failed
- Useful for network resilience
- **Returns:** New selection attempt

### 2. **Database Schema** (`backend/models/order.model.js`)

New fields added to Order model:

```javascript
// Courier Selection Status
courierSelectionStatus: {
  type: String,
  enum: ["not_started", "in_progress", "completed", "failed"],
  default: "not_started",
}

// Selected Courier Details
selectedCourier: {
  courier_id: Number,
  courier_name: String,
  rate: Number,           // Shipping rate in rupees
  rating: Number,         // Courier rating (0-5)
  chargeable_weight: Number,
  estimated_delivery_days: Number,
  estimated_delivery_date: Date,
  cod_charges: Number,
  features: [String],
  selected_at: Date,
}

// Selection Metadata
courierSelectionMetadata: {
  origin_pincode: String,
  destination_pincode: String,
  weight_used: Number,
  payment_method: String,
  available_couriers_count: Number,
  selection_method: String, // "automated" or "manual"
}

// Tracking & Error Handling
courierSelectionError: String,
courierSelectionAttempts: Number,
courierSelectionLastTriedAt: Date,
```

### 3. **Controller Integration** (`backend/controllers/payment.controller.js`)

**`attemptCourierSelection(order, retryCount)`**
- Orchestrates courier selection during order dispatch
- Logs success/failure for observability
- Implements retry logic (up to 2 retries)
- Updates order with selection results
- **Called when:** Admin clicks "Dispatch" status update

**Integration Point in `updateOrderStatus`:**
```javascript
// STEP 1: Automated Courier Selection (if not already selected)
if (requestedStatus === "DISPATCHED" && !order.selectedCourier) {
  const courierSelectionResult = await attemptCourierSelection(order);
  // Logs but doesn't fail if courier selection fails
  // Shipment will be created without explicit courier preference
}

// STEP 2: Ensure Shiprocket Shipment (with selected courier if available)
if (order.selectedCourier?.courier_id) {
  forShiprocket.courier_id = order.selectedCourier.courier_id;
}
```

### 4. **API Endpoints**

#### **1. GET Available Couriers**
```
GET /api/payment/orders/:orderId/available-couriers
```

**Response:**
```json
{
  "message": "Available couriers fetched successfully",
  "selected": {
    "courier_id": 3,
    "courier_name": "BlueDart",
    "rate": 45.50,
    "rating": 4.8,
    "chargeable_weight": 0.5,
    "estimated_delivery_days": 3,
    "estimated_delivery_date": "2026-04-23T00:00:00Z",
    "cod_charges": 0,
    "features": ["COD", "RTO"],
    "selected_at": "2026-04-21T10:30:00Z"
  },
  "available": [
    { "id": 3, "name": "BlueDart", "rate": 45.50, "rating": 4.8, "delivery_days": 3 },
    { "id": 11, "name": "Delhivery", "rate": 50, "rating": 4.6, "delivery_days": 4 },
    { "id": 7, "name": "FedEx", "rate": 65, "rating": 4.9, "delivery_days": 2 }
  ],
  "metadata": {
    "origin_pincode": "110001",
    "destination_pincode": "411001",
    "weight": 0.5,
    "payment_method": "COD"
  }
}
```

#### **2. Manually Select Courier**
```
POST /api/payment/orders/:orderId/select-courier
```

**Request (Option 1: Specific Courier)**
```json
{
  "courierId": 3,
  "courierName": "BlueDart"
}
```

**Request (Option 2: Preferred List)**
```json
{
  "preferredCourierIds": [3, 11, 7]
}
```

**Response:**
```json
{
  "message": "Courier selected successfully",
  "selected": {
    "courier_id": 3,
    "courier_name": "BlueDart",
    "rate": 45.50,
    "rating": 4.8,
    "chargeable_weight": 0.5,
    "estimated_delivery_days": 3,
    "estimated_delivery_date": "2026-04-23T00:00:00Z"
  },
  "metadata": {
    "edd": "2026-04-23T00:00:00Z",
    "rate": 45.50,
    "rating": 4.8,
    "chargeableWeight": 0.5
  }
}
```

---

## Admin UI Display

### Order Dispatch Screen
```
┌─────────────────────────────────────────┐
│ ORDER DISPATCH                          │
├─────────────────────────────────────────┤
│ Order #: 507d1d4ad1e9e09bfcfe70f2      │
│ Customer: Rajesh Kumar (+91 98765...)   │
│ Status: CONFIRMED → DISPATCH            │
├─────────────────────────────────────────┤
│ COURIER SELECTION                       │
│ ─────────────────────────────────────── │
│ Selected Courier: BlueDart              │
│ Rate: ₹45.50                            │
│ Rating: 4.8/5 ⭐                        │
│ Delivery Days: 2-3 days                 │
│ EDD: April 23, 2026                     │
│ Chargeable Weight: 0.5 kg               │
│                                         │
│ [ Change Courier ]  [ Proceed Dispatch] │
├─────────────────────────────────────────┤
│ AVAILABLE ALTERNATIVES                  │
│ • Delhivery (₹50, 4.6★, 3-4 days)      │
│ • FedEx (₹65, 4.9★, 2 days)            │
│ • Ecom Express (₹40, 4.4★, 4 days)     │
└─────────────────────────────────────────┘
```

### Order Details Screen (View)
```
┌─────────────────────────────────────────┐
│ ORDER DETAILS                           │
├─────────────────────────────────────────┤
│ Order #: 507d1d4ad1e9e09bfcfe70f2      │
│ Customer: Rajesh Kumar                  │
│ Status: DISPATCHED                      │
├─────────────────────────────────────────┤
│ 📦 SHIPPING INFO                        │
│ Courier: BlueDart                       │
│ Rate: ₹45.50                            │
│ Rating: 4.8/5                           │
│ Chargeable Weight: 0.5 kg               │
│ EDD: April 23, 2026                     │
│ AWB: 507D1D4AD1E9                       │
│ Tracking: https://shiprocket.co/...     │
│                                         │
│ ⏱️ Delivery Status: In Transit          │
│ Last Update: 2026-04-22 14:30           │
└─────────────────────────────────────────┘
```

---

## Flow Diagrams

### Automatic Selection Flow
```
User clicks "Dispatch"
    ↓
updateOrderStatus called with status=DISPATCHED
    ↓
Check: Already have selectedCourier? → YES → Skip to shipment creation
    ↓ NO
attemptCourierSelection(order) called
    ↓
selectCourierForOrder(order)
    ├─ getAvailableCouriers() → Shiprocket API
    ├─ selectBestCourier() → Algorithm
    └─ formatCourierInfo() → Store in order
    ↓
Order.save() with selectedCourier
    ↓
Shipment creation with courier_id
    ↓
✅ AWB Generation
```

### Manual Selection Flow
```
Admin opens order detail
    ↓
Clicks "Change Courier" button
    ↓
GET /api/payment/orders/:orderId/available-couriers
    ↓
Display list of couriers with rates/ratings
    ↓
Admin selects courier
    ↓
POST /api/payment/orders/:orderId/select-courier
    ├─ Validate courier availability
    ├─ Update order.selectedCourier
    └─ Update courierSelectionMetadata
    ↓
✅ Courier updated, ready for dispatch
```

---

## Error Handling

### Scenario 1: No Couriers Available
```
Error: "No couriers available for this shipment"
Code: "NO_COURIERS_AVAILABLE"
Details: { pincode: "411001", weight: 0.5, paymentMethod: "COD" }

→ Retries automatically (up to 2 times)
→ If still fails, logs warning but doesn't block dispatch
→ Admin can manually force dispatch
```

### Scenario 2: Courier Not Available for Selected Options
```
Error: "Courier 99 not available for this shipment"
Code: "COURIER_NOT_AVAILABLE"
AvailableIds: [3, 11, 7, 15]

→ Admin must select from available list
```

### Scenario 3: Invalid Order State
```
Error: "Couriers can only be selected for confirmed or dispatched orders"
Code: "INVALID_ORDER_STATUS_FOR_COURIER"

→ Must confirm order first
```

### Scenario 4: Shipment Already Created
```
Error: "Courier cannot be changed after shipment creation"
Code: "SHIPMENT_ALREADY_CREATED"

→ To change courier, must cancel and recreate order
```

---

## Configuration & Env Variables

### Required
```env
# Shiprocket Credentials
SHIPROCKET_EMAIL=your_email@shiprocket.in
SHIPROCKET_PASSWORD=your_password

# Shiprocket Origin Pincode (Pickup Location)
SHIPROCKET_ORIGIN_PINCODE=110001
```

### Optional (Courier Selection Parameters)
```env
# Minimum Courier Rating (default: 0)
COURIER_MIN_RATING=3.5

# Preferred Couriers (comma-separated IDs)
PREFERRED_COURIER_IDS=3,11,7

# Retry Timeout (ms)
COURIER_SELECTION_RETRY_DELAY=500
```

---

## Production Considerations

### 1. **Token Management**
- ✅ Implemented in shiprocket.service.js
- Automatic token refresh on 401/403 errors
- 1-hour token TTL with configurable refresh

### 2. **Scalability**
- Service is stateless (no global cache)
- Horizontal scaling ready
- Each order selection is independent

### 3. **Error Recovery**
- ✅ Automatic 2-retry on "no couriers" error
- ✅ Fallback to default shipment if courier selection fails
- ✅ Admin manual override always available

### 4. **Logging & Observability**
```javascript
// Success logging
console.info("[courier-selection] success", {
  orderId: String(order._id),
  courierName: result.courier_name,
  rate: result.rate,
  rating: result.rating,
  edd: result.estimated_delivery_date,
});

// Error logging
console.error("[courier-selection] failure", {
  orderId: String(order._id),
  attempt: order.courierSelectionAttempts,
  error: errorMessage,
  code: error.code,
});
```

### 5. **Database Indexes**
Current indexes are sufficient. Consider adding if heavy filtering:
```javascript
// Optional - for analytics
order.index({ "selectedCourier.courier_id": 1, createdAt: -1 });
order.index({ "courierSelectionStatus": 1, createdAt: -1 });
```

### 6. **API Rate Limiting**
- Shiprocket doesn't publish rate limits
- Implement exponential backoff in retries if needed
- Monitor 429 responses

---

## Testing

### Unit Tests

```javascript
// Test 1: Courier Selection Logic
const couriers = [
  { id: 1, name: 'A', rate: 50, rating: 4.5 },
  { id: 2, name: 'B', rate: 45, rating: 4.8 }, // Expected winner
  { id: 3, name: 'C', rate: 45, rating: 4.6 },
];
const selected = selectBestCourier(couriers);
assert(selected.id === 2); // Lowest rate, highest rating

// Test 2: EDD Calculation
const edd = calculateEDD(3);
// Should be today + 2 days (3 - 1 = 2)

// Test 3: Error Handling
const order = { shippingAddress: {}, totalWeight: 0 };
try {
  await selectCourierForOrder(order);
} catch (error) {
  assert(error.code === "INVALID_ORDER_STATE");
}
```

### Integration Tests

```bash
# 1. Get available couriers
curl -X GET http://localhost:5000/api/payment/orders/507d1d4ad1e9e09bfcfe70f2/available-couriers

# 2. Manually select courier
curl -X POST http://localhost:5000/api/payment/orders/507d1d4ad1e9e09bfcfe70f2/select-courier \
  -H "Content-Type: application/json" \
  -d '{
    "courierId": 3,
    "courierName": "BlueDart"
  }'

# 3. Dispatch order (auto-selection)
curl -X PUT http://localhost:5000/api/payment/update-status \
  -H "Content-Type: application/json" \
  -d '{
    "orderId": "507d1d4ad1e9e09bfcfe70f2",
    "status": "DISPATCHED"
  }'
```

---

## Future Enhancements

- [ ] Machine learning for courier selection (historical performance)
- [ ] A/B testing framework for selection algorithms
- [ ] Bulk courier selection for multiple orders
- [ ] Courier-specific rate negotiation
- [ ] Weekend/holiday-aware EDD calculation
- [ ] Real-time courier availability tracking
- [ ] Webhook notifications on courier selection
- [ ] Admin dashboard analytics on courier usage

---

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| "No couriers available" | Pincode not serviceable | Check pincode validity with Shiprocket |
| "Courier selection failed" | Shiprocket API error | Check credentials & token status |
| "Shipment already created" | Admin tried to change after dispatch | Cancel & recreate order |
| Empty available_couriers list | API response parsing issue | Check Shiprocket response format |
| Slow selection (>5s) | Shiprocket API latency | Add timeouts, implement caching |

---

## Support & Maintenance

**Key Files:**
- Service: `backend/services/courierSelection.service.js`
- Controller: `backend/controllers/payment.controller.js` (attemptCourierSelection)
- Routes: `backend/routes/paymentRoutes.js` (courier endpoints)
- Model: `backend/models/order.model.js` (selectedCourier fields)

**Monitoring:**
- Watch console logs for `[courier-selection]` prefix
- Monitor Shiprocket API response times
- Track failed selections per day (target: <1%)

---

Last Updated: April 21, 2026
System Status: Production Ready ✅
