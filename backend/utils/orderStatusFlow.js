export const ORDER_STATUS_ALLOWED = ["PENDING_PAYMENT", "PLACED", "CONFIRMED", "DISPATCHED", "DELIVERED", "CANCELLED", "RETURNED"];

const ORDER_STATUS_TRANSITIONS = {
  PENDING_PAYMENT: ["PLACED", "CANCELLED"],
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED", "CANCELLED", "RETURNED"],
  DELIVERED: ["RETURNED", "CANCELLED"],
  CANCELLED: [],
  RETURNED: [],
};

export const normalizeOrderStatus = (status) => {
  const normalized = String(status || "").toUpperCase();
  if (normalized === "REFUNDED") return "CANCELLED";
  return normalized;
};

export const isValidOrderStatus = (status) =>
  ORDER_STATUS_ALLOWED.includes(normalizeOrderStatus(status));

export const canTransitionOrderStatus = (fromStatus, toStatus, { allowSame = true } = {}) => {
  const from = normalizeOrderStatus(fromStatus);
  const to = normalizeOrderStatus(toStatus);

  if (!isValidOrderStatus(from) || !isValidOrderStatus(to)) {
    return {
      ok: false,
      code: "INVALID_STATUS",
      message: "Invalid order status",
      from,
      to,
      allowedNext: [],
    };
  }

  if (from === to) {
    return {
      ok: allowSame,
      code: allowSame ? "NOOP" : "SAME_STATUS_NOT_ALLOWED",
      message: allowSame ? "No status change" : "Status is already set",
      from,
      to,
      allowedNext: ORDER_STATUS_TRANSITIONS[from] || [],
    };
  }

  const allowedNext = ORDER_STATUS_TRANSITIONS[from] || [];
  if (!allowedNext.includes(to)) {
    return {
      ok: false,
      code: "INVALID_TRANSITION",
      message: `Invalid status transition: ${from} -> ${to}`,
      from,
      to,
      allowedNext,
    };
  }

  return {
    ok: true,
    code: "OK",
    message: "Transition allowed",
    from,
    to,
    allowedNext,
  };
};
