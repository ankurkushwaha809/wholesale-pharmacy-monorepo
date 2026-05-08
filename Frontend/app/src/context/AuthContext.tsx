import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import * as SecureStore from "expo-secure-store";
import { api, onUnauthorized } from "@/src/api/client";
import { getMe, logoutSession } from "@/src/api";
import { useRouter } from "expo-router";

export type User = {
  _id: string;
  phone: string;
  name?: string;
  email?: string;
  referralCode?: string;
  referredBy?: { _id: string; name?: string; referralCode?: string } | null;
  role?: string;
  kyc?: "APPROVED" | "PENDING" | "REJECTED" | "BLANK";
  isVerified?: boolean;

  // KYC Fields
  aadharNumber?: string;
  aadharDoc?: string;
  aadharBackDoc?: string;
  panNumber?: string;
  panDoc?: string;
  bankName?: string;
  accountHolderName?: string;
  accountNumber?: string;
  ifscCode?: string;
  cancelChequeDoc?: string;
  shopName?: string;
  drugLicenseNumber?: string;
  drugLicenseDoc?: string;
  gstNumber?: string;
  gstDoc?: string;
  shopImage?: string;

  agentProfile?: {
    aadharNumber?: string;
    aadharDoc?: string;
    aadharBackDoc?: string;
    panNumber?: string;
    panDoc?: string;
    bankName?: string;
    accountHolderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    cancelChequeDoc?: string;
    shopName?: string;
    drugLicenseNumber?: string;
    drugLicenseDoc?: string;
    gstNumber?: string;
    gstDoc?: string;
    shopImage?: string;
  };
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, user: User) => Promise<void>;
  logout: () => Promise<void>;
  loadStoredAuth: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

const TOKEN_KEY = "auth_token";
const USER_KEY = "auth_user";

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const saveAuth = useCallback(async (newToken: string, newUser: User) => {
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, newToken);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(newUser));
      setToken(newToken);
      setUser(newUser);
      api.defaults.headers.common["Authorization"] = `Bearer ${newToken}`;
    } catch (e) {
      console.warn("Failed to save auth:", e);
    }
  }, []);

  const login = useCallback(
    async (newToken: string, newUser: User) => {
      await saveAuth(newToken, newUser);
    },
    [saveAuth]
  );

  const logout = useCallback(async () => {
    try {
      // 1. Revoke session on backend (best effort)
      await logoutSession().catch(() => {});

      // 2. Clear local storage
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(USER_KEY);

      // 3. Reset local state
      setToken(null);
      setUser(null);

      // 4. Clear API client headers
      delete api.defaults.headers.common["Authorization"];
    } catch (e) {
      console.warn("Failed to clear auth:", e);
      // Even if API fails, we must clear local state
      await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
      await SecureStore.deleteItemAsync(USER_KEY).catch(() => {});
      setToken(null);
      setUser(null);
      delete api.defaults.headers.common["Authorization"];
    }
  }, []);

  const loadStoredAuth = useCallback(async () => {
    setIsLoading(true);
    try {
      const [storedToken, storedUser] = await Promise.all([
        SecureStore.getItemAsync(TOKEN_KEY),
        SecureStore.getItemAsync(USER_KEY),
      ]);
      if (storedToken && storedUser) {
        const parsed = JSON.parse(storedUser) as User;
        setToken(storedToken);
        setUser(parsed);
        api.defaults.headers.common["Authorization"] = `Bearer ${storedToken}`;
      } else {
        setToken(null);
        setUser(null);
      }
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const freshUser = await getMe();
      setUser(freshUser as User);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(freshUser));
    } catch (err: any) {
      // Don't log 401s as they are handled globally
      if (err?.response?.status !== 401) {
        console.warn("Failed to refresh user:", err);
      }
    }
  }, [token]);

  const router = useRouter();

  // Register global unauthorized handler early
  onUnauthorized(() => {
    logout();
    router.replace("/login");
  });

  useEffect(() => {
    loadStoredAuth();
  }, [loadStoredAuth]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        logout,
        loadStoredAuth,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
