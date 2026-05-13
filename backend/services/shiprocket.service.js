import axios from "axios";

const SHIPROCKET_API_BASE = "https://apiv2.shiprocket.in/v1/external";
const TOKEN_TTL_MS = 60 * 60 * 1000;
const FALLBACK_ITEM_WEIGHT_KG = 0.5;

const tokenCache = {
  token: "",
  expiresAt: 0,
  pending: null,
};

const normalizeText = (value) => String(value || "").trim();
const lowerText = (value) => normalizeText(value).toLowerCase();

const getErrorMessage = (error) =>
  normalizeText(
    error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.response?.data?.errors?.[0]?.message ||
      error?.shiprocket?.message ||
      error?.message ||
      "",
  );

const clearTokenCache = () => {
  tokenCache.token = "";
  tokenCache.expiresAt = 0;
  tokenCache.pending = null;
};

const shouldRefreshToken = (error) => {
  const status = Number(error?.response?.status || error?.shiprocket?.status || 0);
  if (status === 401 || status === 403) return true;

  const message = lowerText(getErrorMessage(error));
  return (
    message.includes("access forbidden") ||
    message.includes("unauthorized") ||
    message.includes("invalid token") ||
    message.includes("token expired") ||
    message.includes("jwt expired")
  );
};

const logShiprocketError = (stage, error, extra = {}) => {
  console.error("Shiprocket error", {
    stage,
    message: getErrorMessage(error),
    status: error?.response?.status || error?.shiprocket?.status || null,
    response: error?.response?.data || error?.shiprocket?.response || null,
    ...extra,
  });
};

const raiseShiprocketError = (stage, error, fallbackMessage) => {
  const message = getErrorMessage(error) || fallbackMessage;
  const wrapped = new Error(message);
  wrapped.shiprocket = {
    stage,
    message,
    status: error?.response?.status || error?.shiprocket?.status || null,
    response: error?.response?.data || error?.shiprocket?.response || null,
  };
  return wrapped;
};

const shiprocketRequest = async (runner) => {
  let refreshed = false;

  while (true) {
    const token = await getShiprocketToken({ forceRefresh: refreshed });

    try {
      return await runner(token);
    } catch (error) {
      if (refreshed || !shouldRefreshToken(error)) {
        throw error;
      }

      clearTokenCache();
      refreshed = true;
    }
  }
};

const pickFirstString = (...values) => {
  for (const value of values) {
    const text = normalizeText(value);
    if (text) return text;
  }
  return "";
};

const digitsOnly = (value) => normalizeText(value).replace(/\D/g, "");

const resolveItemWeight = (weight) => {
  const numeric = Number(weight);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric * 100) / 100;
  }
  return FALLBACK_ITEM_WEIGHT_KG;
};

const roundWeight = (weight) => Math.round(Number(weight || 0) * 100) / 100;

const calculateTotalWeight = (orderDoc = {}, items = []) => {
  const storedTotalWeight = Number(orderDoc.totalWeight || orderDoc.weight);
  if (Number.isFinite(storedTotalWeight) && storedTotalWeight > 0) {
    return Math.max(0.01, roundWeight(storedTotalWeight));
  }

  const total = (Array.isArray(items) ? items : []).reduce((sum, item) => {
    const itemWeight = resolveItemWeight(item?.weight);
    const quantity = Number(item?.quantity || item?.units || 1);
    return sum + itemWeight * (Number.isFinite(quantity) && quantity > 0 ? quantity : 1);
  }, 0);

  return Math.max(0.01, roundWeight(total));
};

const calculateDimensions = (orderDoc = {}, items = []) => {
  // Priority 1: Stored dimensions on the order document
  if (orderDoc.length && orderDoc.breadth && orderDoc.height) {
    return {
      length: Math.max(0.5, Number(orderDoc.length)),
      breadth: Math.max(0.5, Number(orderDoc.breadth)),
      height: Math.max(0.5, Number(orderDoc.height)),
    };
  }

  const validItems = (Array.isArray(items) ? items : []).filter(item => item && !item.isCancelled);
  if (validItems.length === 0) {
    return { length: 10, breadth: 10, height: 5 };
  }

  let totalVolume = 0;
  let maxL = 0;
  let maxB = 0;
  let maxH = 0;

  validItems.forEach(item => {
    const product = item?.product || item?.productId || {};
    const l = Number(product?.length || item?.length || 10);
    const b = Number(product?.breadth || item?.breadth || 10);
    const h = Number(product?.height || item?.height || 5);
    const qty = Number(item?.quantity || item?.units || 1);

    totalVolume += (l * b * h * qty);
    maxL = Math.max(maxL, l);
    maxB = Math.max(maxB, b);
    maxH = Math.max(maxH, h);
  });

  // Smart Bulk Packing Logic:
  // We assume the items are packed into a box that tries to be efficient.
  // 1. Start with the dimensions of the largest single item.
  let finalL = maxL;
  let finalB = maxB;
  let finalH = maxH;

  // 2. If the total volume is greater than our starting box, we expand it.
  const currentVolume = finalL * finalB * finalH;
  if (totalVolume > currentVolume) {
    const multiplier = Math.pow(totalVolume / currentVolume, 1/3);
    finalL = Math.round(finalL * multiplier * 10) / 10;
    finalB = Math.round(finalB * multiplier * 10) / 10;
    finalH = Math.round(finalH * multiplier * 10) / 10;
  }

  // Ensure minimums for Shiprocket
  return {
    length: Math.ceil(Math.max(maxL, finalL, 0.5)),
    breadth: Math.ceil(Math.max(maxB, finalB, 0.5)),
    height: Math.ceil(Math.max(maxH, finalH, 0.5)),
  };
};

const inferCity = (shippingAddress = {}) => {
  const direct = pickFirstString(shippingAddress.city);
  if (direct) return direct;

  const parts = pickFirstString(shippingAddress.address)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length >= 2) return parts[parts.length - 2];
  return parts[0] || "";
};

const inferState = (shippingAddress = {}) => {
  const direct = pickFirstString(shippingAddress.state);
  if (direct) return direct;

  const pincode = digitsOnly(shippingAddress.pincode);
  const prefix = Number(pincode.slice(0, 2));
  const map = {
    11: "Delhi",
    12: "Haryana",
    13: "Uttar Pradesh",
    14: "Punjab",
    15: "Punjab",
    16: "Chandigarh",
    17: "Himachal Pradesh",
    18: "Jammu and Kashmir",
    19: "Punjab",
    20: "Maharashtra",
    21: "Madhya Pradesh",
    22: "Madhya Pradesh",
    23: "Uttar Pradesh",
    24: "Uttar Pradesh",
    25: "Uttar Pradesh",
    26: "Uttar Pradesh",
    27: "Uttar Pradesh",
    28: "Uttar Pradesh",
    29: "Uttar Pradesh",
    30: "Rajasthan",
    31: "Rajasthan",
    32: "Rajasthan",
    33: "Punjab",
    34: "Rajasthan",
    36: "Gujarat",
    37: "Gujarat",
    38: "Gujarat",
    39: "Gujarat",
    40: "Maharashtra",
    41: "Maharashtra",
    42: "Maharashtra",
    43: "Maharashtra",
    44: "Maharashtra",
    45: "Madhya Pradesh",
    46: "Madhya Pradesh",
    48: "Madhya Pradesh",
    49: "Chhattisgarh",
    50: "Telangana",
    51: "Andhra Pradesh",
    52: "Andhra Pradesh",
    53: "Andhra Pradesh",
    56: "Karnataka",
    57: "Karnataka",
    58: "Karnataka",
    59: "Karnataka",
    60: "Tamil Nadu",
    61: "Tamil Nadu",
    62: "Tamil Nadu",
    63: "Tamil Nadu",
    64: "Tamil Nadu",
    67: "Andhra Pradesh",
    68: "Kerala",
    69: "Kerala",
    70: "West Bengal",
    71: "West Bengal",
    72: "West Bengal",
    73: "West Bengal",
    74: "West Bengal",
    75: "Odisha",
    76: "Odisha",
    77: "Odisha",
    78: "Assam",
    79: "Assam",
    80: "Bihar",
    81: "Bihar",
    82: "Jharkhand",
    83: "Uttar Pradesh",
    84: "Bihar",
    85: "Jharkhand",
    91: "Uttar Pradesh",
  };

  if (prefix && map[prefix]) return map[prefix];

  const raw = pickFirstString(shippingAddress.address).toUpperCase();
  const checks = [
    ["UTTAR PRADESH", "Uttar Pradesh"],
    ["MAHARASHTRA", "Maharashtra"],
    ["RAJASTHAN", "Rajasthan"],
    ["KARNATAKA", "Karnataka"],
    ["TAMIL NADU", "Tamil Nadu"],
    ["WEST BENGAL", "West Bengal"],
    ["GUJARAT", "Gujarat"],
    ["MADHYA PRADESH", "Madhya Pradesh"],
    ["BIHAR", "Bihar"],
    ["DELHI", "Delhi"],
    ["PUNJAB", "Punjab"],
    ["HARYANA", "Haryana"],
    ["KERALA", "Kerala"],
    ["ANDHRA", "Andhra Pradesh"],
    ["TELANGANA", "Telangana"],
    ["ODISHA", "Odisha"],
    ["ORISSA", "Odisha"],
  ];

  for (const [needle, state] of checks) {
    if (raw.includes(needle)) return state;
  }

  return "Uttar Pradesh";
};

const normalizePaymentMode = (order = {}) => {
  const direct = lowerText(order.paymentMethod || order.payment_method || order.paymentMode);
  if (direct === "cod") return "COD";
  if (direct === "prepaid" || direct === "online") return "Prepaid";

  const paymentStatus = lowerText(order.paymentStatus || order.payment_status);
  if (paymentStatus === "paid" || paymentStatus === "partial_paid") return "Prepaid";
  return "COD";
};

const extractFirstValue = (response, keys) => {
  const values = [];
  for (const key of keys) {
    values.push(response?.[key]);
    values.push(response?.data?.[key]);
    values.push(response?.response?.[key]);
    values.push(response?.response?.data?.[key]);
    values.push(response?.shipments?.[0]?.[key]);
    values.push(response?.data?.shipments?.[0]?.[key]);
    values.push(response?.response?.data?.shipments?.[0]?.[key]);
  }

  for (const value of values) {
    const text = normalizeText(value);
    if (text) return text;
  }

  return null;
};

const extractAwbCode = (response) => {
  const direct = extractFirstValue(response, ["awb_code", "awb", "awbCode", "awb_number", "awbNo"]);
  if (direct) return direct;

  const scan = (node) => {
    if (!node || typeof node !== "object") return null;

    for (const [key, value] of Object.entries(node)) {
      if (key.toLowerCase().includes("awb")) {
        const text = normalizeText(value);
        if (text) return text;
      }

      if (value && typeof value === "object") {
        const nested = scan(value);
        if (nested) return nested;
      }
    }

    return null;
  };

  return scan(response);
};

const extractTrackingStatus = (response) => {
  const payload = response?.data ?? response;
  const candidates = [
    payload?.tracking_data?.shipment_track?.[0]?.current_status,
    payload?.tracking_data?.shipment_track?.[0]?.current_status_state,
    payload?.tracking_data?.shipment_track?.[0]?.status,
    payload?.[Object.keys(payload)[0]]?.tracking_data?.shipment_track?.[0]?.current_status, // track?order_id response
    payload?.tracking_data?.shipment_track_activities?.[0]?.["sr-status"],
    payload?.tracking_data?.shipment_track_activities?.[0]?.activity,
    payload?.tracking_data?.shipment_status,
    payload?.shipment_status,
    payload?.status,
    payload?.current_status,
    payload?.message,
  ];

  for (const candidate of candidates) {
    const text = normalizeText(candidate);
    if (text) return text;
  }

  return "";
};

const getPickupLocations = async () => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.get(`${SHIPROCKET_API_BASE}/settings/company/pickup`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }),
    );

    const payload = response?.data ?? response ?? {};
    const arrays = [payload?.data, payload?.pickup_locations, payload?.pickupLocations].filter(Array.isArray);
    const locations = arrays
      .flat()
      .map((item) => (typeof item === "string" ? { pickup_location: item } : item))
      .filter(Boolean)
      .map((item) => normalizeText(item.pickup_location || item.pickupLocation || item.name))
      .filter(Boolean);

    return [...new Set(locations)];
  } catch (error) {
    logShiprocketError("pickup_locations", error);
    return [];
  }
};

const getPickupLocation = (payload) =>
  normalizeText(
    payload?.pickup_location ||
      payload?.pickupLocation ||
      process.env.SHIPROCKET_PICKUP_LOCATION ||
      process.env.PICKUP_LOCATION ||
      "Main",
  );

const getPickupPincode = (payload = {}) => {
  const candidates = [
    payload?.pickup_pincode,
    payload?.pickupPostcode,
    payload?.pickup_postcode,
    process.env.SHIPROCKET_PICKUP_PINCODE,
    process.env.SHIPROCKET_PICKUP_POSTCODE,
    process.env.PICKUP_PINCODE,
  ];

  for (const candidate of candidates) {
    const digits = digitsOnly(candidate);
    if (digits.length >= 6) return digits.slice(0, 6);
  }

  return "110001";
};

const parsePositiveNumber = (...values) => {
  for (const value of values) {
    if (value == null) continue;
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return Math.round(value * 100) / 100;
    }

    const text = normalizeText(value);
    if (!text) continue;
    const cleaned = text.replace(/,/g, "").replace(/[^0-9.-]/g, "");
    const num = Number(cleaned);
    if (Number.isFinite(num) && num > 0) {
      return Math.round(num * 100) / 100;
    }
  }

  return null;
};

const parseEstimatedDeliveryDays = (...values) => {
  for (const value of values) {
    if (value == null) continue;

    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return Math.max(1, Math.ceil(value));
    }

    const text = normalizeText(value);
    if (!text) continue;

    const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–|—)\s*(\d+(?:\.\d+)?)/i);
    if (rangeMatch) {
      const maxValue = Math.max(Number(rangeMatch[1]), Number(rangeMatch[2]));
      if (Number.isFinite(maxValue) && maxValue > 0) return Math.max(1, Math.ceil(maxValue));
    }

    const numericMatch = text.match(/\d+(?:\.\d+)?/g);
    if (numericMatch && numericMatch.length > 0) {
      const nums = numericMatch.map(Number).filter((num) => Number.isFinite(num) && num > 0);
      if (nums.length > 0) {
        return Math.max(1, Math.ceil(Math.max(...nums)));
      }
    }

    const parsedDate = new Date(text);
    if (!Number.isNaN(parsedDate.getTime())) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(parsedDate);
      end.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
      if (Number.isFinite(diffDays) && diffDays > 0) {
        return diffDays;
      }
    }
  }

  return null;
};

const normalizeServiceabilityCourier = (item = {}) => {
  const courierId = normalizeText(item.courier_company_id ?? item.courier_id ?? item.id);
  const courierName = normalizeText(item.courier_name ?? item.courier_company_name ?? item.name);
  const baseRate = parsePositiveNumber(item.rate, item.freight_charge, item.shipping_charge, item.courier_charge);
  const totalRate = parsePositiveNumber(item.total_charges, item.total_charge, item.net_rate);
  const codCharges = parsePositiveNumber(item.cod_charges, item.cod_fees, item.cod_charge);
  
  // Rule: Shiprocket's freight_charge usually includes GST, but 'surge' charges might be separate.
  // We calculate: Total = freight_charge + (sum of all surges) + cod_charges
  let rate = parsePositiveNumber(item.total_charges, item.total_charge, item.net_rate);
  const freight = parsePositiveNumber(item.freight_charge, item.rate, item.shipping_charge);
  const surges = Array.isArray(item.surge) ? item.surge.reduce((sum, s) => sum + (parsePositiveNumber(s.charge) || 0), 0) : 0;
  
  if (!rate) {
    // If no total_charges, we build it from components
    rate = (freight || 0) + surges;
    
    // If we only have base rate without GST (rare), add it
    // But usually freight_charge already has it.
  } else {
    // Even if we have rate, some surcharges might be missing from 'total_charges' in certain API versions
    // We take the MAX of provided total and our calculated components to be safe
    rate = Math.max(rate, (freight || 0) + surges);
  }

  // Final check: If it's still 0, fallback to baseRate logic
  if (!rate && baseRate) {
    rate = (baseRate + (codCharges || 0)) * 1.18;
  }
  
  // Safety Buffer: Add 20% to cover max possible additional charges (Prepaid only, no COD):
  // - Fuel surcharge: ~10% (changes daily)
  // - Courier fallback/Weight re-measurement at courier hub: ~10%
  // This ensures estimate shown >= actual deducted, always.
  if (rate) {
    rate = Math.round(rate * 1.20 * 100) / 100;
  }
  
  const rating = parsePositiveNumber(item.rating, item.courier_rating, item.review_count, item.reviews);
  const chargeableWeight = parsePositiveNumber(item.charge_weight, item.chargeable_weight, item.weight);
  const maxDeliveryDays = parseEstimatedDeliveryDays(item.estimated_delivery_days, item.delivery_days, item.transit_time, item.etd, item.delivery_date);
  const estimatedDeliveryDays = maxDeliveryDays == null ? null : Math.max(0, maxDeliveryDays - 1);

  return {
    courier_id: courierId,
    courier_name: courierName,
    rate,
    rating,
    chargeable_weight: chargeableWeight,
    estimated_delivery_days: estimatedDeliveryDays,
    max_delivery_days: maxDeliveryDays,
    etd: normalizeText(item.etd ?? item.delivery_date ?? item.estimated_delivery_date),
    raw: item,
  };
};

const extractServiceabilityCouriers = (payload) => {
  const candidates = [
    payload?.available_courier_companies,
    payload?.data?.available_courier_companies,
    payload?.data,
    payload?.response?.available_courier_companies,
    payload?.response?.data?.available_courier_companies,
    payload?.response?.data,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate.map(normalizeServiceabilityCourier).filter((item) => item.courier_id || item.courier_name);
    }
  }

  return [];
};

export const selectBestShiprocketCourier = (couriers = []) => {
  const normalized = (Array.isArray(couriers) ? couriers : [])
    .map((courier) => ({
      ...courier,
      rate: Number.isFinite(Number(courier?.rate)) ? Number(courier.rate) : null,
      rating: Number.isFinite(Number(courier?.rating)) ? Number(courier.rating) : 0,
      chargeable_weight: Number.isFinite(Number(courier?.chargeable_weight)) ? Number(courier.chargeable_weight) : null,
      estimated_delivery_days: Number.isFinite(Number(courier?.estimated_delivery_days)) ? Number(courier.estimated_delivery_days) : null,
      max_delivery_days: Number.isFinite(Number(courier?.max_delivery_days)) ? Number(courier.max_delivery_days) : null,
    }))
    .filter((courier) => courier.courier_id || courier.courier_name);

  if (!normalized.length) return null;

  // Sort by rate ascending
  const ranked = [...normalized]
    .filter(c => Number.isFinite(c.rate) && c.rate > 0)
    .sort((a, b) => a.rate - b.rate);

  if (!ranked.length) return normalized[0] || null;

  // 1. CHEAPEST COURIER: We want its ID so Shiprocket deducts the minimum possible amount.
  const cheapestCourier = ranked[0];

  // 2. SAFE ESTIMATE COURIER: We take the ~40th percentile courier to provide a high enough estimate
  // so the user never feels like they were under-quoted if Shiprocket falls back to a costlier option.
  const safeIdx = Math.min(Math.floor(ranked.length * 0.4), ranked.length - 1);
  const safeCourier = ranked[safeIdx] || cheapestCourier;

  // We return the cheapest courier's object (so its ID is used for AWB) 
  // BUT we replace its rate with the safe courier's rate for the UI estimate.
  return {
    ...cheapestCourier,
    rate: safeCourier.rate
  };
};

export const getShiprocketServiceability = async ({
  pickupPincode,
  deliveryPincode,
  weight,
  cod,
  length = 10,
  breadth = 10,
  height = 5,
}) => {
  const pickup = digitsOnly(pickupPincode);
  const delivery = digitsOnly(deliveryPincode);
  const shipmentWeight = Math.max(0.01, roundWeight(weight));

  if (pickup.length < 6) {
    const e = new Error("Shiprocket pickup pincode is required for courier serviceability lookup");
    e.shiprocket = { stage: "serviceability", message: "SHIPROCKET_PICKUP_PINCODE is missing" };
    throw e;
  }

  if (delivery.length < 6) {
    const e = new Error("Shiprocket delivery pincode is required for courier serviceability lookup");
    e.shiprocket = { stage: "serviceability", message: "Delivery pincode is missing" };
    throw e;
  }

  try {
    const res = await shiprocketRequest((token) =>
      axios.get("https://apiv2.shiprocket.in/v1/external/courier/serviceability/", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          pickup_postcode: pickup,
          delivery_postcode: delivery,
          cod: cod ? 1 : 0,
          weight: shipmentWeight,
          length: Math.max(0.01, roundWeight(length)),
          breadth: Math.max(0.01, roundWeight(breadth)),
          height: Math.max(0.01, roundWeight(height)),
        },
      }),
    );

    const payload = res?.data ?? res ?? {};
    const couriers = extractServiceabilityCouriers(payload);

    return {
      pickupPincode: pickup,
      deliveryPincode: delivery,
      weight: shipmentWeight,
      cod: Boolean(cod),
      couriers,
      raw: payload,
    };
  } catch (err) {
    const responseMessage =
      err.response?.data?.message ||
      err.response?.data?.error ||
      err.response?.data?.errors?.[0]?.message ||
      err.message ||
      "Failed to fetch Shiprocket courier serviceability";
    const e = new Error(responseMessage);
    e.shiprocket = {
      stage: "serviceability",
      message: responseMessage,
      response: err.response?.data,
      status: err.response?.status,
    };
    throw e;
  }
};

export const getShiprocketCourierSelection = async (orderDoc, { pickupPincode } = {}) => {
  const payload = mapOrderToShiprocketPayload(orderDoc);
  const pickup = digitsOnly(pickupPincode || getPickupPincode(orderDoc));
  const deliveryPincode = digitsOnly(
    payload.delivery_address?.pincode ||
      payload.billing_pincode ||
      orderDoc?.shippingAddress?.pincode ||
      orderDoc?.pincode,
  );
  const cod = String(payload.payment_method || "").toUpperCase() === "COD";
  const serviceability = await getShiprocketServiceability({
    pickupPincode: pickup,
    deliveryPincode,
    weight: payload.weight,
    cod,
    length: payload.length,
    breadth: payload.breadth,
    height: payload.height,
  });
  const selectedCourier = selectBestShiprocketCourier(serviceability.couriers);

  if (!selectedCourier) {
    const rawResponse = serviceability.raw || {};
    const shiprocketMessage = rawResponse.message || (rawResponse.data && typeof rawResponse.data === 'string' ? rawResponse.data : "");
    const errorDetail = shiprocketMessage ? `: ${shiprocketMessage}` : "";
    
    const e = new Error(`No courier service available for this address (Pincode: ${deliveryPincode})${errorDetail}`);
    e.shiprocket = {
      stage: "serviceability",
      message: "No courier options returned",
      deliveryPincode,
      weight: payload.weight,
      response: rawResponse,
    };
    
    console.error("❌ Shiprocket Serviceability Failed:", {
      orderId: payload.order_id,
      pincode: deliveryPincode,
      weight: payload.weight,
      cod,
      response: rawResponse
    });
    
    throw e;
  }

  return {
    payload,
    serviceability,
    selectedCourier,
  };
};

const extractPickupLocationsFromError = (error) => {
  const payload = error?.response?.data || {};
  const candidates = [];

  const pushCandidate = (value) => {
    const text = normalizeText(value);
    if (text) candidates.push(text);
  };

  const scan = (node) => {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const item of node) scan(item);
      return;
    }
    if (typeof node !== "object") return;

    pushCandidate(node.pickup_location);
    pushCandidate(node.pickupLocation);
    pushCandidate(node.name);

    for (const value of Object.values(node)) {
      if (value && typeof value === "object") scan(value);
    }
  };

  scan(payload);
  return [...new Set(candidates)];
};

const buildPayload = (orderDoc = {}) => {
  const shippingAddress = orderDoc.shippingAddress || {};
  const customerName = pickFirstString(orderDoc.customerName, orderDoc.user?.name, orderDoc.userId?.name, shippingAddress.name, "Customer");
  const orderId = pickFirstString(orderDoc.orderId, orderDoc._id);
  const pincode = digitsOnly(orderDoc.pincode || shippingAddress.pincode || orderDoc.delivery_address?.pincode);
  const totalAmount = Number(orderDoc.payableAmount ?? orderDoc.totalAmount ?? orderDoc.totalAmt ?? 0);
  const items = (Array.isArray(orderDoc.items) ? orderDoc.items : Array.isArray(orderDoc.cartItems) ? orderDoc.cartItems : [])
    .filter(item => item && item.isCancelled !== true && String(item.status || "").toUpperCase() !== "CANCELLED");
  const totalWeight = calculateTotalWeight(orderDoc, items);
  const dims = calculateDimensions(orderDoc, items);

  return {
    order_id: orderId,
    order_date: new Date().toISOString().slice(0, 10) + ` ${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`,
    pickup_location: getPickupLocation(orderDoc),
    billing_customer_name: customerName.split(/\s+/)[0] || customerName || "Customer",
    billing_last_name: customerName.split(/\s+/).slice(1).join(" ").trim(),
    billing_address: pickFirstString(orderDoc.address, shippingAddress.address, shippingAddress.shopName, "Address not provided"),
    billing_city: pickFirstString(shippingAddress.city, inferCity(shippingAddress)),
    billing_pincode: pincode || "",
    billing_address_2: "",
    billing_state: pickFirstString(shippingAddress.state, inferState(shippingAddress)),
    billing_country: "India",
    billing_email: pickFirstString(orderDoc.user?.email, orderDoc.userId?.email, "noemail@example.com"),
    billing_phone: pickFirstString(
      shippingAddress.phone,
      shippingAddress.mobile,
      shippingAddress.phoneNumber,
      orderDoc.delivery_address?.phone,
      orderDoc.delivery_address?.mobile,
      orderDoc.user?.phone,
      orderDoc.userId?.mobile,
      orderDoc.userId?.phone,
      "9999999999"
    ),
    shipping_is_billing: true,
    order_items: items.map((item) => ({
      name: pickFirstString(item.productName, item.name, "Product"),
      sku: pickFirstString(item.sku, item.productId?._id, item.productId, item.product) || "sku",
      units: Number(item.quantity || 1),
      selling_price: Number(item.price || item.finalSellingPrice || 0),
    })),
    payment_method: normalizePaymentMode(orderDoc),
    sub_total: totalAmount,
    length: dims.length,
    breadth: dims.breadth,
    height: dims.height,
    weight: totalWeight,
    cod_amount: normalizePaymentMode(orderDoc) === "COD" ? totalAmount : 0,
  };
};

export const invalidateShiprocketTokenCache = () => clearTokenCache();

export const getShiprocketToken = async ({ forceRefresh = false } = {}) => {
  const email = normalizeText(process.env.SHIPROCKET_EMAIL);
  const password = normalizeText(process.env.SHIPROCKET_PASSWORD);

  if (!email || !password) {
    const error = new Error("Shiprocket credentials missing. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in .env");
    error.shiprocket = { stage: "config", message: "SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD are required" };
    throw error;
  }

  if (!forceRefresh && tokenCache.token && tokenCache.expiresAt > Date.now()) {
    return tokenCache.token;
  }

  if (tokenCache.pending) {
    return tokenCache.pending;
  }

  tokenCache.pending = (async () => {
    try {
      const response = await axios.post(`${SHIPROCKET_API_BASE}/auth/login`, { email, password });
      const token = normalizeText(response?.data?.token);
      if (!token) {
        throw new Error("Shiprocket login did not return a token");
      }

      tokenCache.token = token;
      tokenCache.expiresAt = Date.now() + TOKEN_TTL_MS;
      return token;
    } catch (error) {
      clearTokenCache();
      throw raiseShiprocketError("login", error, "Failed to login to Shiprocket");
    } finally {
      tokenCache.pending = null;
    }
  })();

  return tokenCache.pending;
};

export const mapOrderToShiprocketPayload = (orderDoc) => buildPayload(orderDoc);

export const createShiprocketOrder = async (orderPayload, options = {}) => {
  const payload = { ...orderPayload };
  const desiredPickup = getPickupLocation({
    pickup_location: payload.pickup_location || options.pickupLocation,
  });

  const attemptCreate = async (pickupLocation) =>
    shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/orders/create/adhoc`,
        {
          ...payload,
          pickup_location: pickupLocation,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      ),
    );

  try {
    return await attemptCreate(desiredPickup);
  } catch (error) {
    const message = lowerText(getErrorMessage(error));
    const pickupLooksBad =
      message.includes("pickup location") ||
      message.includes("pickup_location") ||
      message.includes("pickup is invalid") ||
      message.includes("pickup location invalid");

    if (!pickupLooksBad || options.retryPickup === false) {
      logShiprocketError("create_order", error, { pickupLocation: desiredPickup });
      throw raiseShiprocketError("create_order", error, "Failed to create Shiprocket order");
    }

    const fallbackFromError = extractPickupLocationsFromError(error);
    const fallbackFromApi = await getPickupLocations();
    const fallbackLocations = [...new Set([...fallbackFromError, ...fallbackFromApi])];
    const fallbackPickup = fallbackLocations.find((location) => location && location !== desiredPickup) || fallbackLocations[0];

    if (!fallbackPickup) {
      throw raiseShiprocketError("create_order", error, "Failed to create Shiprocket order with a valid pickup location");
    }

    try {
      return await attemptCreate(fallbackPickup);
    } catch (retryError) {
      logShiprocketError("create_order_pickup_retry", retryError, {
        pickupLocation: fallbackPickup,
        originalPickupLocation: desiredPickup,
      });
      throw raiseShiprocketError("create_order", retryError, "Failed to create Shiprocket order");
    }
  }
};

export const generateAWB = async (shipmentId, courierId) => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/courier/assign/awb`,
        {
          shipment_id: Number(shipmentId) || shipmentId,
          ...(courierId ? { courier_id: Number(courierId) || courierId } : {}),
        },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    const payload = response?.data ?? response ?? {};
    return payload?.response?.data ?? payload?.response ?? payload;
  } catch (error) {
    logShiprocketError("awb", error, { shipmentId });
    throw raiseShiprocketError("awb", error, "Failed to generate AWB");
  }
};

export const getShiprocketWalletBalance = async () => {
  const endpoints = [
    { method: "get", url: `${SHIPROCKET_API_BASE}/account/details/wallet-balance` },
    { method: "get", url: `${SHIPROCKET_API_BASE}/settings/company/details` },
    { method: "post", url: `${SHIPROCKET_API_BASE}/settings/company/details` },
    { method: "get", url: `${SHIPROCKET_API_BASE}/account/details` },
    { method: "get", url: `${SHIPROCKET_API_BASE}/account/wallet-balance` },
    { method: "get", url: `${SHIPROCKET_API_BASE}/account/balance` },
    { method: "get", url: `${SHIPROCKET_API_BASE}/settings/account` },
  ];

  const parseBalance = (payload) => {
    const numericCandidates = [
      payload?.balance_amount,
      payload?.wallet_balance,
      payload?.balance,
      payload?.available_balance,
      payload?.usable_amount,
      payload?.usableAmount,
      payload?.current_balance,
      payload?.currentBalance,
      payload?.data?.balance_amount,
      payload?.data?.wallet_balance,
      payload?.data?.balance,
      payload?.data?.available_balance,
      payload?.data?.usable_amount,
      payload?.data?.usableAmount,
      payload?.data?.current_balance,
      payload?.data?.currentBalance,
      payload?.response?.balance_amount,
      payload?.response?.wallet_balance,
      payload?.response?.balance,
      payload?.response?.available_balance,
      payload?.response?.usable_amount,
      payload?.response?.usableAmount,
      payload?.response?.current_balance,
      payload?.response?.currentBalance,
      payload?.response?.data?.balance_amount,
      payload?.response?.data?.wallet_balance,
      payload?.response?.data?.balance,
      payload?.response?.data?.available_balance,
      payload?.response?.data?.usable_amount,
      payload?.response?.data?.usableAmount,
      payload?.response?.data?.current_balance,
      payload?.response?.data?.currentBalance,
    ];

    for (const candidate of numericCandidates) {
      const num = Number(candidate);
      if (Number.isFinite(num)) {
        return Math.round(num * 100) / 100;
      }
    }

    const visited = new Set();
    const deepScan = (node) => {
      if (!node || typeof node !== "object") return null;
      if (visited.has(node)) return null;
      visited.add(node);

      for (const [key, value] of Object.entries(node)) {
        const lowerKey = String(key || "").toLowerCase();
        if (/(wallet|balance)/.test(lowerKey)) {
          const num = Number(value);
          if (Number.isFinite(num)) return Math.round(num * 100) / 100;
        }
        if (value && typeof value === "object") {
          const nested = deepScan(value);
          if (nested != null) return nested;
        }
      }
      return null;
    };

    return deepScan(payload);
  };

  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const res = await shiprocketRequest((token) => {
        const config = { headers: { Authorization: `Bearer ${token}` } };
        if (endpoint.method === "post") {
          return axios.post(endpoint.url, {}, config);
        }
        return axios.get(endpoint.url, config);
      });

      const raw = res?.data || {};
      const balance = parseBalance(raw);
      if (balance != null) {
        return {
          balance,
          currency: "INR",
          raw,
        };
      }
    } catch (error) {
      lastError = error;
    }
  }

  const responseMessage =
    lastError?.response?.data?.message ||
    lastError?.response?.data?.error ||
    lastError?.response?.data?.errors?.[0]?.message ||
    lastError?.message ||
    "Failed to fetch Shiprocket wallet balance";

  const error = new Error(responseMessage);
  error.shiprocket = {
    stage: "wallet_balance",
    message: responseMessage,
    response: lastError?.response?.data,
    status: lastError?.response?.status,
  };
  throw error;
};

export const generateLabel = async (shipmentId) => {
  try {
    const ids = Array.isArray(shipmentId) ? shipmentId : [Number(shipmentId) || shipmentId];
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/courier/generate/label`,
        { shipment_id: ids },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    const payload = response?.data ?? response ?? {};
    const labelUrl = payload?.label_url || payload?.response?.label_url || payload?.data?.label_url || payload?.url || null;
    return { label_url: labelUrl, raw: payload };
  } catch (error) {
    logShiprocketError("label", error, { shipmentId });
    throw raiseShiprocketError("label", error, "Failed to generate label");
  }
};

export const generateManifest = async (shipmentId) => {
  try {
    const ids = Array.isArray(shipmentId) ? shipmentId : [Number(shipmentId) || shipmentId];
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/manifests/generate`,
        { shipment_id: ids },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("manifest", error, { shipmentId });
    throw raiseShiprocketError("manifest", error, "Failed to generate manifest");
  }
};

export const schedulePickup = async (shipmentId) => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/courier/generate/pickup`,
        { shipment_id: shipmentId },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("pickup", error, { shipmentId });
    throw raiseShiprocketError("pickup", error, "Failed to schedule pickup");
  }
};

export const trackShipment = async (awb) => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.get(`${SHIPROCKET_API_BASE}/courier/track/awb/${encodeURIComponent(normalizeText(awb))}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("track", error, { awb });
    throw raiseShiprocketError("track", error, "Failed to track shipment");
  }
};

export const trackShipmentByOrderId = async (orderId) => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.get(`${SHIPROCKET_API_BASE}/courier/track?order_id=${encodeURIComponent(normalizeText(orderId))}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("track_by_order_id", error, { orderId });
    throw raiseShiprocketError("track_by_order_id", error, "Failed to track shipment by order ID");
  }
};

export const cancelShiprocketOrders = async (shiprocketOrderIds = []) => {
  if (!Array.isArray(shiprocketOrderIds) || shiprocketOrderIds.length === 0) return { success: false, message: "No IDs provided" };
  
  try {
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/orders/cancel`,
        { ids: shiprocketOrderIds },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("cancel_orders", error, { shiprocketOrderIds });
    throw raiseShiprocketError("cancel_orders", error, "Failed to cancel orders on Shiprocket");
  }
};

export const cancelShiprocketAwb = async (awbs = []) => {
  if (!Array.isArray(awbs) || awbs.length === 0) return { success: false, message: "No AWBs provided" };
  
  try {
    const response = await shiprocketRequest((token) =>
      axios.post(
        `${SHIPROCKET_API_BASE}/orders/cancel/awb`,
        { awbs: awbs },
        { headers: { Authorization: `Bearer ${token}` } },
      ),
    );

    return response?.data ?? response ?? {};
  } catch (error) {
    logShiprocketError("cancel_awb", error, { awbs });
    throw raiseShiprocketError("cancel_awb", error, "Failed to cancel AWB on Shiprocket");
  }
};

export const normalizeShiprocketStatus = (value) => {
  const text = lowerText(value);
  if (!text) return "";
  if (text.includes("delivered")) return "DELIVERED";
  if (text.includes("cancel")) return "CANCELLED";
  
  // RTO Handling
  if (text.includes("rto") || text.includes("return")) {
    return "RETURNED";
  }

  // Active Dispatch Handling
  if (
    text.includes("ship") || 
    text.includes("dispatch") || 
    text.includes("transit") || 
    text.includes("pickup") || 
    text.includes("picked up") ||
    text.includes("out for delivery") ||
    text.includes("reached") ||
    text.includes("manifest") ||
    text.includes("awb")
  ) {
    return "DISPATCHED";
  }

  if (text.includes("confirm") || text.includes("book")) return "CONFIRMED";
  if (text.includes("place") || text.includes("create")) return "PLACED";
  
  return "";
};

export const extractShiprocketTrackingStatus = (response) => extractTrackingStatus(response);

export const extractShiprocketShipmentId = (response) =>
  extractFirstValue(response, ["shipment_id", "shipmentId", "id"]);

export const extractShiprocketAwbCode = (response) => extractAwbCode(response);

export const parseShiprocketWebhookPayload = (payload) => {
  const body = payload?.body && typeof payload.body === "object" ? payload.body : payload;
  const raw = body || {};

  const shipmentId = pickFirstString(
    raw?.shipment_id,
    raw?.shipmentId,
    raw?.shipment?.id,
    raw?.data?.shipment_id,
    raw?.data?.shipmentId,
    raw?.response?.shipment_id,
    raw?.response?.shipmentId,
  );

  const awbCode = extractAwbCode(raw);
  const status = pickFirstString(
    raw?.status,
    raw?.current_status,
    raw?.data?.status,
    raw?.data?.current_status,
    raw?.tracking_data?.shipment_track?.[0]?.current_status,
    raw?.tracking_data?.shipment_track?.[0]?.status,
    raw?.shipment_status,
  );
  const orderId = pickFirstString(
    raw?.order_id,
    raw?.orderId,
    raw?.data?.order_id,
    raw?.data?.orderId,
    raw?.shipment?.order_id,
    raw?.shipment?.orderId,
  );
  const courierName = pickFirstString(
    raw?.courier_name,
    raw?.courierName,
    raw?.data?.courier_name,
    raw?.data?.courierName,
    raw?.tracking_data?.shipment_track?.[0]?.courier_name,
  );
  const trackingUrl = pickFirstString(raw?.tracking_url, raw?.trackingUrl, raw?.data?.tracking_url);

  return {
    raw,
    orderId,
    shipmentId,
    awbCode,
    courierName,
    status,
    normalizedStatus: normalizeShiprocketStatus(status),
    trackingUrl,
  };
};

export const isShiprocketStatusRefundable = (statusIdOrName) => {
  if (!statusIdOrName) return true; // Default to free if unknown
  
  const refundableStatuses = [1, 2, 3, 4, 8, 17, 18, 19, 42, 43, 44, 46];
  const refundableNames = ["canceled", "cancelled", "new", "pickup scheduled", "awb assigned", "label generated", "ready to ship"];

  const sid = Number(statusIdOrName);
  if (!isNaN(sid)) {
    return refundableStatuses.includes(sid);
  }

  const sname = String(statusIdOrName).toLowerCase();
  return refundableNames.some(name => sname.includes(name));
};

export const getShiprocketOrderDetails = async (shiprocketOrderId) => {
  try {
    const response = await shiprocketRequest((token) =>
      axios.get(`${SHIPROCKET_API_BASE}/orders/show/${shiprocketOrderId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }),
    );
    return response?.data?.data || response?.data || response;
  } catch (error) {
    logShiprocketError("get_order_details", error, { shiprocketOrderId });
    throw raiseShiprocketError("get_order_details", error, "Failed to fetch Shiprocket order details");
  }
};

