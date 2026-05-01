"use client";

import {
  createContext,
  useState,
  useContext,
  useCallback,
  useEffect,
  useRef,
} from "react";
import * as api from "@/api";
import { getImageUrl } from "@/utils/product";

export const AppContext = createContext();

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context)
    throw new Error("useAppContext must be used within AppProvider");
  return context;
};

const DISMISSED_NOTIFICATION_IDS_STORAGE_PREFIX =
  "lucent.website.notificationDismissedIds:";

function normalizeNotificationTimestamp(value) {
  const timestamp =
    typeof value === "number" ? value : new Date(value || 0).getTime();
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
}

function normalizeNotificationIds(ids) {
  return Array.from(
    new Set(
      (Array.isArray(ids) ? ids : [])
        .map((id) => String(id || "").trim())
        .filter(Boolean),
    ),
  );
}

function normalizeId(id) {
  if (!id) return "";
  if (typeof id === "string") return id.trim();
  if (id.buffer && typeof id.buffer === "object") {
    const buf = id.buffer;
    const keys = Object.keys(buf).map(Number).sort((a,b)=>a-b);
    return keys.map(k => ('0' + buf[k].toString(16)).slice(-2)).join('');
  }
  return String(id).trim();
}

function mapCartItem(item) {
  const p = item?.product;
  if (!p?._id) return null;
  const rawImages = p.productImages || p.images || p.image || [];
  const imgs = Array.isArray(rawImages)
    ? rawImages
    : [rawImages].filter(Boolean);
  const firstImg = imgs[0] || "";
  const imgUrl = getImageUrl(firstImg);
  return {
    _id: p._id,
    name: p.productName || "",
    price: Number(p.finalSellingPrice ?? p.sellingPrice ?? 0),
    image: imgUrl,
    qty: item.quantity ?? 1,
    stockQuantity:
      p.stockQuantity != null ? Number(p.stockQuantity) : undefined,
    gstPercent: Number(p.gstPercent ?? 0),
    gstAmount: Number(p.gstAmount ?? item?.pricing?.gstAmount ?? 0),
    minOrderQty: p.minOrderQty != null ? Number(p.minOrderQty) : undefined,
  };
}

export const AppProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [cartItems, setCartItems] = useState([]);
  const [cartUpdatedAt, setCartUpdatedAt] = useState(0);
  const [cartLoading, setCartLoading] = useState(false);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [notificationLastSeenAt, setNotificationLastSeenAt] = useState(0);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState([]);
  const [notificationStateReady, setNotificationStateReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const publicCacheRef = useRef(new Map());
  
  const getNotificationStorageKey = useCallback(() => {
    return user?._id ? `lucent.website.notificationLastSeenAt:${user._id}` : null;
  }, [user?._id]);

  const getDismissedNotificationStorageKey = useCallback(() => {
    return user?._id
      ? `${DISMISSED_NOTIFICATION_IDS_STORAGE_PREFIX}${user._id}`
      : null;
  }, [user?._id]);

  // SUPPORT STATES (Moved inside the component)
  const [supportTickets, setSupportTickets] = useState([]);
  const [activeTicket, setActiveTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const pollingRef = useRef(null);

  // Authentication Initialization
  useEffect(() => {
    const initAuth = async () => {
      if (typeof window === "undefined") {
        setAuthLoading(false);
        return;
      }

      const storedToken = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");
      const storedCart = localStorage.getItem("cart");

        if (storedToken) {
          setToken(storedToken);
          if (storedUser && storedUser !== "undefined" && storedUser !== "null") {
            try {
              const parsedUser = JSON.parse(storedUser);
              if (parsedUser && typeof parsedUser === "object") {
                setUser(parsedUser);
              }
            } catch (e) {
              console.warn("Failed to parse cached user:", e);
            }
          }
          if (storedCart) {
            try {
              setCartItems(JSON.parse(storedCart));
            } catch {}
          }
          setAuthLoading(false);
        } else {
          setAuthLoading(false);
        }

      if (!storedToken) return;

      console.log("[Auth] Starting background validation...");
      
      try {
        const freshUser = await api.getMe();
        if (freshUser) {
          setUser(freshUser);
          localStorage.setItem("user", JSON.stringify(freshUser));
        }
      } catch (err) {
        console.warn("Auth validation failed:", err);
        if (err.status === 401 || err.status === 403) {
          setToken(null);
          setUser(null);
          localStorage.removeItem("token");
          localStorage.removeItem("user");
        }
      } finally {
        setAuthLoading(false);
      }
    };

    initAuth();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !notificationStateReady) return;
    const key = getNotificationStorageKey();
    if (!key) return;

    if (notificationLastSeenAt > 0) {
      localStorage.setItem(key, String(notificationLastSeenAt));
    }
  }, [notificationLastSeenAt, notificationStateReady, getNotificationStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !notificationStateReady) return;
    const key = getDismissedNotificationStorageKey();
    if (!key) return;

    if (dismissedNotificationIds.length > 0) {
      localStorage.setItem(key, JSON.stringify(dismissedNotificationIds));
      return;
    }

    localStorage.removeItem(key);
  }, [
    dismissedNotificationIds,
    notificationStateReady,
    getDismissedNotificationStorageKey,
  ]);

  // Load notification state when user changes. API state wins, localStorage is fallback.
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!user?._id || !token) {
      setNotificationLastSeenAt(0);
      setDismissedNotificationIds([]);
      setNotificationStateReady(false);
      return;
    }

    const lastSeenKey = getNotificationStorageKey();
    const dismissedKey = getDismissedNotificationStorageKey();
    const localLastSeen = normalizeNotificationTimestamp(
      lastSeenKey ? localStorage.getItem(lastSeenKey) : 0,
    );
    let localDismissedIds = [];

    if (dismissedKey) {
      try {
        localDismissedIds = normalizeNotificationIds(
          JSON.parse(localStorage.getItem(dismissedKey) || "[]"),
        );
      } catch {
        localDismissedIds = [];
      }
    }

    setNotificationLastSeenAt(localLastSeen);
    setDismissedNotificationIds(localDismissedIds);
    setNotificationStateReady(true);

    let cancelled = false;

    api
      .getNotificationState()
      .then((response) => {
        if (cancelled) return;
        const state = response?.data || response || {};
        const remoteLastSeen = normalizeNotificationTimestamp(
          state.lastSeenAt,
        );
        const remoteDismissedIds = normalizeNotificationIds(
          state.dismissedIds,
        );
        setNotificationLastSeenAt((prev) => Math.max(prev, remoteLastSeen));
        setDismissedNotificationIds((prev) =>
          normalizeNotificationIds([...prev, ...remoteDismissedIds]),
        );

        if (localLastSeen > remoteLastSeen) {
          api.markNotificationsRead(localLastSeen).catch(() => {});
        }

        const remoteDismissedSet = new Set(remoteDismissedIds);
        const idsToSync = localDismissedIds.filter(
          (id) => !remoteDismissedSet.has(id),
        );
        if (idsToSync.length > 0) {
          api.deleteNotifications(idsToSync).catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [
    user?._id,
    token,
    getNotificationStorageKey,
    getDismissedNotificationStorageKey,
  ]);

  const login = useCallback((authToken, userData) => {
    setToken(authToken);
    setUser(userData);
    if (typeof window !== "undefined") {
      localStorage.setItem("token", authToken);
      localStorage.setItem("user", JSON.stringify(userData));
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setCartItems([]);
    setCartUpdatedAt(0);
    setWishlistItems([]);
    setNotificationLastSeenAt(0);
    setDismissedNotificationIds([]);
    setNotificationStateReady(false);
    publicCacheRef.current.clear();
    setSupportTickets([]); // Reset support on logout
    setActiveTicket(null);
    setMessages([]);
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("cart");
    }
  }, []);

  const markNotificationsSeen = useCallback((timestamp = Date.now()) => {
    const next = Number(timestamp);
    const safeTimestamp = Number.isFinite(next) ? next : Date.now();
    setNotificationLastSeenAt((prev) => Math.max(prev, safeTimestamp));
    if (token) {
      api.markNotificationsRead(safeTimestamp).catch(() => {});
    }
  }, [token]);

  const dismissNotification = useCallback((id) => {
    const safeId = String(id || "").trim();
    if (!safeId) return;

    setDismissedNotificationIds((prev) =>
      prev.includes(safeId) ? prev : [...prev, safeId],
    );

    if (token) {
      api.deleteNotification(safeId).catch(() => {});
    }
  }, [token]);

  const dismissNotifications = useCallback((ids = []) => {
    const safeIds = normalizeNotificationIds(ids);
    if (safeIds.length === 0) return;

    setDismissedNotificationIds((prev) =>
      normalizeNotificationIds([...prev, ...safeIds]),
    );

    if (token) {
      api.deleteNotifications(safeIds).catch(() => {});
    }
  }, [token]);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const freshUser = await api.getMe();
      setUser(freshUser);
      localStorage.setItem("user", JSON.stringify(freshUser));
    } catch (err) {
      console.warn("Failed to refresh user:", err);
    }
  }, [token]);

  // Sync user state when token is cleared (logout) is now handled inside initAuth and logout function.

  const refreshCart = useCallback(async () => {
    if (!token) {
      setCartItems([]);
      setCartUpdatedAt(0);
      if (typeof window !== "undefined") localStorage.removeItem("cart");
      return;
    }
    try {
      const res = await api.getCart();
      const raw = res?.items ?? [];
      const mapped = raw.map((i) => mapCartItem(i)).filter(Boolean);
      setCartItems(mapped);
      if (typeof window !== "undefined") {
        localStorage.setItem("cart", JSON.stringify(mapped));
      }
      setCartUpdatedAt(
        mapped.length > 0 ? normalizeNotificationTimestamp(res?.updatedAt) : 0,
      );
    } catch (error) {
      // Don't clear cart on transient network errors to avoid flicker
      console.warn("Failed to refresh cart:", error);
    }
  }, [token]);

  const refreshWishlist = useCallback(async () => {
    if (!token) {
      setWishlistItems([]);
      return;
    }
    try {
      const res = await api.getWishlist();
      const raw = res?.data || res || [];
      const mapped = raw.map(p => {
          const img = p?.productImages?.[0] || p?.image;
          return {
              _id: p._id,
              name: p.productName || p.name,
              price: Number(p.finalSellingPrice ?? p.sellingPrice ?? 0),
              image: getImageUrl(img),
              unit: p.packSize || "1 unit",
              stockQuantity: p.stockQuantity != null ? Number(p.stockQuantity) : undefined,
              updatedAt: p.updatedAt || Date.now(),
          };
      });
      setWishlistItems(mapped);
    } catch (err) {
      console.warn("Failed to refresh wishlist:", err);
    }
  }, [token]);

  const fetchWithCache = useCallback(
    async (cacheKey, loader, ttlMs = 60000) => {
      const now = Date.now();
      const cached = publicCacheRef.current.get(cacheKey);
      if (cached?.value !== undefined && cached.expiresAt > now) {
        return cached.value;
      }

      if (cached?.promise) {
        return cached.promise;
      }

      const promise = Promise.resolve()
        .then(loader)
        .then((value) => {
          publicCacheRef.current.set(cacheKey, {
            value,
            expiresAt: Date.now() + Math.max(1000, Number(ttlMs) || 0),
          });
          return value;
        })
        .catch((error) => {
          publicCacheRef.current.delete(cacheKey);
          throw error;
        });

      publicCacheRef.current.set(cacheKey, {
        promise,
        expiresAt: now + Math.max(1000, Number(ttlMs) || 0),
      });
      return promise;
    },
    [],
  );

  const serializeParams = useCallback((params = {}) => {
    const clean = Object.fromEntries(
      Object.entries(params)
        .filter(([, value]) => value != null && value !== "")
        .sort(([a], [b]) => a.localeCompare(b)),
    );
    return JSON.stringify(clean);
  }, []);

  const getCategories = useCallback(
    () =>
      fetchWithCache(
        "categories:all",
        () => api.getCategories(),
        5 * 60 * 1000,
      ),
    [fetchWithCache],
  );
  const getBrands = useCallback(
    () => fetchWithCache("brands:all", () => api.getBrands(), 5 * 60 * 1000),
    [fetchWithCache],
  );
  const getMarketingBanners = useCallback(
    () =>
      fetchWithCache(
        "banners:active",
        () => api.getMarketingBanners(),
        5 * 60 * 1000,
      ),
    [fetchWithCache],
  );
  const getProducts = useCallback(
    (params = {}) => {
      const cacheKey = `products:${serializeParams(params)}`;
      return fetchWithCache(
        cacheKey,
        async () => {
          const res = await api.getProducts(params);
          if (res?.products) {
            return {
              ...res,
              products: res.products.map((p) => ({
                ...p,
                _id: normalizeId(p._id),
              })),
            };
          } else if (Array.isArray(res)) {
            return res.map((p) => ({ ...p, _id: normalizeId(p._id) }));
          }
          return res;
        },
        60 * 1000,
      );
    },
    [fetchWithCache, serializeParams],
  );
  const getProductById = useCallback(
    (id) =>
      fetchWithCache(
        `product:${String(id || "").trim()}`,
        async () => {
          const res = await api.getProductById(id);
          if (res && res._id) {
            res._id = normalizeId(res._id);
          }
          return res;
        },
        60 * 1000,
      ),
    [fetchWithCache],
  );

  useEffect(() => {
    refreshCart();
    refreshWishlist();
  }, [refreshCart, refreshWishlist]);

  const addToCart = useCallback(
    async (productId, quantity = 1) => {
      if (!token) return;
      const normalizedId = normalizeId(productId);
      
      // Optimistic Update
      setCartItems((prev) => {
        const existing = prev.find((i) => i._id === normalizedId);
        if (existing) {
          return prev.map((i) =>
            i._id === normalizedId ? { ...i, qty: i.qty + quantity } : i,
          );
        }
        // We don't have full product data here, but refreshCart will fetch it.
        // For now, just add a skeleton item so the button flips.
        return [...prev, { _id: normalizedId, qty: quantity }];
      });

      try {
        await api.addToCart(normalizedId, quantity);
        await refreshCart();
      } catch (err) {
        console.error("Add to cart error:", err);
        refreshCart(); // Rollback/Sync
      }
    },
    [token, refreshCart],
  );

  const updateCartQty = useCallback(
    async (productId, quantity) => {
      if (!token) return;
      const normalizedId = normalizeId(productId);
      const targetQty = Math.max(0, Number(quantity) || 0);

      // Optimistic Update
      setCartItems((prev) => {
        if (targetQty <= 0) return prev.filter((i) => i._id !== normalizedId);
        return prev.map((i) =>
          i._id === normalizedId ? { ...i, qty: targetQty } : i,
        );
      });

      try {
        if (targetQty <= 0) await api.removeFromCart(normalizedId);
        else await api.updateCartQty(normalizedId, targetQty);
        await refreshCart();
      } catch (err) {
        console.error("Update cart qty error:", err);
        refreshCart(); // Rollback/Sync
      }
    },
    [token, refreshCart],
  );

  const removeFromCart = useCallback(
    async (productId) => {
      if (!token) return;
      const normalizedId = normalizeId(productId);

      // Optimistic Update
      setCartItems((prev) => prev.filter((i) => i._id !== normalizedId));

      try {
        await api.removeFromCart(normalizedId);
        await refreshCart();
      } catch (err) {
        console.error("Remove from cart error:", err);
        refreshCart(); // Rollback/Sync
      }
    },
    [token, refreshCart],
  );

  const toggleWishlist = useCallback(async (item) => {
    if (!token) return;
    
    // Optimistic Update
    setWishlistItems((prev) => {
      const exists = prev.find((p) => p._id === item._id);
      if (exists) return prev.filter((p) => p._id !== item._id);
      return [
        ...prev,
        {
          _id: item._id,
          name: item.name,
          price: item.price,
          image: item.image,
          unit: item.unit || "1 unit",
          stockQuantity:
            item.stockQuantity != null ? Number(item.stockQuantity) : undefined,
          updatedAt: item.updatedAt || Date.now(),
        },
      ];
    });

    try {
      await api.toggleWishlistApi(item._id);
    } catch (err) {
      console.error("Wishlist toggle error:", err);
      refreshWishlist();
    }
  }, [token, refreshWishlist]);

  const isInWishlist = useCallback(
    (id) => wishlistItems.some((p) => p._id === id),
    [wishlistItems],
  );

  const getProductImageUrl = (path) => getImageUrl(path);
  const getBrandImageUrl = (path) => getImageUrl(path);

  // --- SUPPORT ACTIONS ---

  const fetchSupportTickets = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.getMySupportTickets();
      setSupportTickets(res?.data || res || []);
    } catch (err) {
      console.error("Error fetching tickets:", err);
    }
  }, [token]);

  const loadTicketChat = useCallback(
    async (ticketId) => {
      if (!token) return;
      setSupportLoading(true);
      try {
        const res = await api.getSupportTicketById(ticketId);
        const data = res?.data || res;
        setMessages(data?.messages || []);
        setActiveTicket(data?.ticket || data);
      } catch (err) {
        console.error("Error loading chat:", err);
      } finally {
        setSupportLoading(false);
      }
    },
    [token],
  );

  const sendSupportMsg = useCallback(
    async (text, category = "OTHER", extra = {}) => {
      if (!token || !text.trim()) return;
      try {
        if (!activeTicket || activeTicket.status === "CLOSED") {
          const res = await api.createSupportTicket({
            message: text,
            category,
            contactName: extra.contactName,
            contactPhone: extra.contactPhone,
            contactEmail: extra.contactEmail,
            problemType: extra.problemType || category,
            attachment: extra.attachment,
          });
          const newTicket = res?.data || res;
          setActiveTicket(newTicket);
          setMessages([]);
          fetchSupportTickets();
        } else {
          const res = await api.sendSupportMessage(
            activeTicket._id,
            text,
            extra.attachment,
          );
          const newMsg = res?.data || res;
          setMessages((prev) => [...prev, newMsg]);
          fetchSupportTickets();
        }
      } catch (err) {
        console.error("Failed to send message:", err);
        throw err;
      }
    },
    [token, activeTicket, fetchSupportTickets],
  );

  // POLLING LOGIC (Syncs with your mobile 4s interval)
  useEffect(() => {
    if (activeTicket?._id && token) {
      pollingRef.current = setInterval(async () => {
        try {
          const res = await api.getSupportTicketById(activeTicket._id);
          const data = res?.data || res;
          const serverMsgs = data?.messages || [];

          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m._id));
            const newMsgs = serverMsgs.filter((m) => !existingIds.has(m._id));
            if (newMsgs.length === 0) return prev;
            const merged = [...prev, ...newMsgs].sort(
              (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
            );
            return merged;
          });
        } catch (e) {}
      }, 4000);
    }
    return () => clearInterval(pollingRef.current);
  }, [activeTicket?._id, token]);

  return (
    <AppContext.Provider
      value={{
        // Auth & Identity
        user,
        token,
        login,
        logout,
        refreshUser,
        authLoading,
        sendOtp: api.sendOtp,
        verifyOtp: api.verifyOtp,
        loginWithPassword: api.loginWithPassword,
        sendPasswordResetOtp: api.sendPasswordResetOtp,
        verifyPasswordResetOtp: api.verifyPasswordResetOtp,
        completePasswordReset: api.completePasswordReset,
        completeRegistration: api.completeRegistration,

        // Support System
        supportTickets,
        activeTicket,
        messages,
        supportLoading,
        fetchSupportTickets,
        loadTicketChat,
        sendSupportMsg,
        setActiveTicket,
        setMessages,

        // Products & Media
        getCategories,
        getProducts,
        getProductById,
        getBrands,
        getMarketingBanners,
        getImageUrl,
        getProductImageUrl,
        getBrandImageUrl,

        // Cart & Wishlist
        cartItems,
        cartUpdatedAt,
        cartLoading,
        addToCart,
        updateCartQty,
        removeFromCart,
        refreshCart,
        wishlistItems,
        toggleWishlist,
        isInWishlist,
        notificationLastSeenAt,
        dismissedNotificationIds,
        markNotificationsSeen,
        dismissNotification,
        dismissNotifications,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
