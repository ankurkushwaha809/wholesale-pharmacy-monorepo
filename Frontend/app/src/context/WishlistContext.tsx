import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { getWishlist, toggleWishlistApi, clearWishlistApi } from "../api";
import { useAuth } from "./AuthContext";
import { normalizeProduct, AppProduct } from "../utils/product";

export type WishlistItem = {
  _id: string;
  name: string;
  price: number;
  image: string;
  unit: string;
};

type WishlistContextType = {
  items: WishlistItem[];
  toggleWishlist: (item: WishlistItem) => Promise<void>;
  isInWishlist: (id: string) => boolean;
  clearWishlist: () => Promise<void>;
  loading: boolean;
  refreshWishlist: () => Promise<void>;
};

const WishlistContext = createContext<WishlistContextType | null>(null);

export const WishlistProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [loading, setLoading] = useState(false);
  const { isAuthenticated } = useAuth();

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const res = await getWishlist();
      if (res.success && Array.isArray(res.data)) {
        const mapped = res.data.map(p => {
            const norm = normalizeProduct(p);
            return norm ? {
                _id: norm._id,
                name: norm.name,
                price: norm.price,
                image: norm.image,
                unit: norm.unit
            } : null;
        }).filter(Boolean) as WishlistItem[];
        setItems(mapped);
      }
    } catch (err) {
      console.error("Wishlist fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  const toggleWishlist = async (item: WishlistItem) => {
    if (!isAuthenticated) return;
    
    // Optimistic UI update
    const isCurrentlyIn = items.some(i => i._id === item._id);
    if (isCurrentlyIn) {
        setItems(prev => prev.filter(i => i._id !== item._id));
    } else {
        setItems(prev => [...prev, item]);
    }

    try {
      await toggleWishlistApi(item._id);
      // Optional: refresh from server to be sure
      // refreshWishlist();
    } catch (err) {
      console.error("Wishlist toggle error:", err);
      // Rollback on error
      refreshWishlist();
    }
  };

  const isInWishlist = (id: string) => {
    return items.some((p) => p._id === id);
  };

  const clearWishlist = async () => {
    if (!isAuthenticated) return;
    const previousItems = [...items];
    setItems([]);
    try {
      await clearWishlistApi();
    } catch (err) {
      console.error("Wishlist clear error:", err);
      setItems(previousItems);
    }
  };

  return (
    <WishlistContext.Provider
      value={{ items, toggleWishlist, isInWishlist, clearWishlist, loading, refreshWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside WishlistProvider");
  return ctx;
};
