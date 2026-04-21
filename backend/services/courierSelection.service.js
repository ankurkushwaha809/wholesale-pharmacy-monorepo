import { getShiprocketToken, shiprocketRequest } from "./shiprocket.service.js";
import axios from "axios";

const SHIPROCKET_API_BASE = "https://apiv2.shiprocket.in/v1/external";

/**
 * Get available couriers from Shiprocket serviceability API
 * @param {Object} params - Serviceability parameters
 * @param {string} params.origin_pincode - Pickup pincode
 * @param {string} params.destination_pincode - Delivery pincode
 * @param {number} params.weight - Total weight in kg
 * @param {string} params.cod - "0" for prepaid, "1" for COD
 * @returns {Promise<Array>} Array of available couriers
 */
export const getAvailableCouriers = async (params) => {
  if (!params.origin_pincode || !params.destination_pincode || !params.weight) {
    throw new Error("Missing required parameters: origin_pincode, destination_pincode, weight");
  }

  return shiprocketRequest(async (token) => {
    try {
      const response = await axios.get(`${SHIPROCKET_API_BASE}/courier/serviceability`, {
        params,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const couriers = response.data?.data?.available_courier_services || [];
      
      if (!Array.isArray(couriers)) {
        throw new Error("Invalid response structure from Shiprocket serviceability API");
      }

      // Map and normalize courier data
      return couriers.map((courier) => ({
        id: courier.courier_id || courier.id,
        name: courier.courier_name || courier.name,
        rate: parseFloat(courier.rate) || 0,
        rating: parseFloat(courier.rating) || 0,
        delivery_days: parseInt(courier.delivery_days) || 1,
        chargeable_weight: parseFloat(courier.chargeable_weight) || params.weight,
        etd: courier.etd || null,
        cod_charges: parseFloat(courier.cod_charges) || 0,
        features: courier.features || [],
        original_data: courier, // Store original for reference
      }));
    } catch (error) {
      const message = error.response?.data?.message || error.message || "Failed to fetch courier serviceability";
      const err = new Error(message);
      err.shiprocket = {
        stage: "serviceability",
        status: error.response?.status,
        response: error.response?.data,
      };
      throw err;
    }
  });
};

/**
 * Select best courier based on rate and rating
 * Logic:
 * 1. Filter couriers by minimum chargeable weight
 * 2. Sort by rate (ascending), then by rating (descending)
 * 3. Return the first (best) option
 *
 * @param {Array} couriers - Array of available couriers
 * @param {Object} options - Selection options
 * @param {number} options.minRating - Minimum acceptable rating (default 0)
 * @param {Array} options.preferredCouriers - List of preferred courier IDs/names
 * @returns {Object|null} Selected courier or null if no suitable option
 */
export const selectBestCourier = (couriers, options = {}) => {
  if (!Array.isArray(couriers) || couriers.length === 0) {
    return null;
  }

  const { minRating = 0, preferredCouriers = [] } = options;

  // Filter by minimum rating
  let filtered = couriers.filter((c) => c.rating >= minRating);

  if (filtered.length === 0) {
    console.warn("No couriers meet minimum rating requirement", {
      minRating,
      availableRatings: couriers.map((c) => ({ name: c.name, rating: c.rating })),
    });
    filtered = couriers; // Fallback to all if none meet rating
  }

  // Check for preferred couriers first
  if (preferredCouriers.length > 0) {
    const preferred = filtered.find(
      (c) =>
        preferredCouriers.includes(String(c.id)) ||
        preferredCouriers.includes(String(c.name).toLowerCase())
    );

    if (preferred) {
      return preferred;
    }
  }

  // Sort by rate (lowest first), then by rating (highest first)
  const sorted = filtered.sort((a, b) => {
    const rateDiff = a.rate - b.rate;
    if (rateDiff !== 0) return rateDiff;
    return b.rating - a.rating; // Higher rating is better
  });

  return sorted[0];
};

/**
 * Calculate Estimated Delivery Date (EDD)
 * Formula: (max_delivery_days - 1) as per requirement
 * 
 * @param {number} deliveryDays - Delivery days from courier
 * @param {Date} orderDate - Order date (default: now)
 * @returns {Date} EDD
 */
export const calculateEDD = (deliveryDays, orderDate = null) => {
  const numDays = parseInt(deliveryDays) || 1;
  const eddDays = Math.max(1, numDays - 1);
  
  const date = orderDate ? new Date(orderDate) : new Date();
  date.setDate(date.getDate() + eddDays);
  
  return date;
};

/**
 * Validate courier selection response structure
 * @param {Object} courier - Courier object from selection
 * @returns {Array} Array of validation issues, empty if valid
 */
export const validateCourierSelection = (courier) => {
  const issues = [];

  if (!courier) issues.push("courier_not_selected");
  if (!courier?.id) issues.push("missing_courier_id");
  if (!courier?.name) issues.push("missing_courier_name");
  if (typeof courier?.rate !== "number" || courier.rate < 0) issues.push("invalid_rate");
  if (typeof courier?.rating !== "number" || courier.rating < 0) issues.push("invalid_rating");
  if (typeof courier?.delivery_days !== "number" || courier.delivery_days < 1) issues.push("invalid_delivery_days");
  if (typeof courier?.chargeable_weight !== "number" || courier.chargeable_weight <= 0) issues.push("invalid_chargeable_weight");

  return issues;
};

/**
 * Format courier info for display and storage
 * @param {Object} courier - Selected courier
 * @returns {Object} Formatted courier info
 */
export const formatCourierInfo = (courier) => {
  if (!courier) return null;

  return {
    courier_id: courier.id,
    courier_name: courier.name,
    rate: Math.round(courier.rate * 100) / 100,
    rating: Math.round(courier.rating * 100) / 100,
    chargeable_weight: Math.round(courier.chargeable_weight * 100) / 100,
    estimated_delivery_days: courier.delivery_days,
    estimated_delivery_date: calculateEDD(courier.delivery_days),
    cod_charges: courier.cod_charges ? Math.round(courier.cod_charges * 100) / 100 : 0,
    features: courier.features || [],
    selected_at: new Date(),
  };
};

/**
 * Complete courier selection workflow
 * 1. Fetch available couriers from Shiprocket
 * 2. Apply selection logic
 * 3. Return selected courier with formatted info
 *
 * @param {Object} order - Order document (must have shippingAddress, totalWeight)
 * @param {string} originPincode - Pickup pincode (default: from env SHIPROCKET_ORIGIN_PINCODE)
 * @param {Object} options - Selection options
 * @returns {Promise<Object>} Selected courier info
 */
export const selectCourierForOrder = async (order, originPincode = null, options = {}) => {
  if (!order) {
    throw new Error("Order is required");
  }

  const destPincode = String(order.shippingAddress?.pincode || "").trim();
  if (!destPincode) {
    throw new Error("Order must have destination pincode in shippingAddress");
  }

  const weight = Number(order.totalWeight || 0);
  if (weight <= 0) {
    throw new Error("Order must have valid totalWeight > 0");
  }

  const paymentMethod = String(order.paymentMethod || "COD").toUpperCase();
  const isCOD = paymentMethod === "COD" ? "1" : "0";

  const origin = originPincode || process.env.SHIPROCKET_ORIGIN_PINCODE || "110001";

  try {
    const couriers = await getAvailableCouriers({
      origin_pincode: origin,
      destination_pincode: destPincode,
      weight,
      cod: isCOD,
    });

    if (couriers.length === 0) {
      const err = new Error("No couriers available for this shipment");
      err.code = "NO_COURIERS_AVAILABLE";
      err.details = { pincode: destPincode, weight, paymentMethod };
      throw err;
    }

    const selected = selectBestCourier(couriers, options);

    if (!selected) {
      const err = new Error("Could not select courier after filtering");
      err.code = "COURIER_SELECTION_FAILED";
      err.details = { courierCount: couriers.length };
      throw err;
    }

    const validation = validateCourierSelection(selected);
    if (validation.length > 0) {
      const err = new Error(`Selected courier validation failed: ${validation.join(", ")}`);
      err.code = "COURIER_VALIDATION_FAILED";
      err.details = { issues: validation };
      throw err;
    }

    return {
      selected_courier: formatCourierInfo(selected),
      available_couriers: couriers.map((c) => ({
        id: c.id,
        name: c.name,
        rate: c.rate,
        rating: c.rating,
        delivery_days: c.delivery_days,
      })),
      selection_metadata: {
        origin_pincode: origin,
        destination_pincode: destPincode,
        weight,
        payment_method: paymentMethod,
        selected_at: new Date(),
      },
    };
  } catch (error) {
    const err = new Error(`Courier selection failed: ${error.message}`);
    err.code = error.code || "COURIER_SELECTION_ERROR";
    err.original = error;
    throw err;
  }
};

/**
 * Retry courier selection with fallback options
 * Useful if initial selection fails or options change
 *
 * @param {Object} order - Order document
 * @param {Object} previousSelection - Previous selection attempt (for context)
 * @param {Object} options - Override options
 * @returns {Promise<Object>} New selection attempt
 */
export const retryCourierSelection = async (order, previousSelection = null, options = {}) => {
  // Log previous attempt
  if (previousSelection) {
    console.warn("Retrying courier selection", {
      orderId: String(order._id || ""),
      previousError: previousSelection.error || null,
      previousAttemptTime: previousSelection.attemptTime || null,
    });
  }

  // Try with slightly relaxed constraints if previous failed
  const retryOptions = {
    minRating: previousSelection?.minRating ? previousSelection.minRating * 0.8 : 0,
    ...options,
  };

  return selectCourierForOrder(order, null, retryOptions);
};
