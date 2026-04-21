const normalizeText = (value) => String(value || "").trim();
const lowerText = (value) => normalizeText(value).toLowerCase();

const normalizePaymentMode = (order = {}) => {
  const direct = lowerText(order.paymentMode || order.payment_method || order.paymentMethod);
  console.log("DEBUG normalizePaymentMode:", {
    paymentMode: order.paymentMode,
    payment_method: order.payment_method,
    paymentMethod: order.paymentMethod,
    direct
  });
  
  if (direct === "cod") {
    console.log("  -> Detected COD (direct)");
    return "COD";
  }
  if (direct === "prepaid" || direct === "online") {
    console.log("  -> Detected Prepaid (direct)");
    return "Prepaid";
  }

  const paymentStatus = lowerText(order.paymentStatus || order.payment_status);
  console.log("  paymentStatus:", paymentStatus);
  if (paymentStatus === "paid" || paymentStatus === "partial_paid") {
    console.log("  -> Detected Prepaid (status)");
    return "Prepaid";
  }
  console.log("  -> Defaulting to COD");
  return "COD";
};

const testOrder = { 
  paymentStatus: "paid", 
  paymentMethod: "ONLINE" 
};

const result = normalizePaymentMode(testOrder);
console.log("\nFinal Result:", result);
