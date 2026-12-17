"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  registerCustomer,
  loginCustomer,
  getCurrentCustomer,
  logoutCustomer,
  verifyCustomerSession,
  type LiveSignupInput,
} from "@/lib/services/live-customer-auth";
import { getActiveSubscription, getDaysRemaining, isSubscribed as checkSubscribed } from "@/lib/services/subscription";
import { clearFavouritesCache } from "@/lib/services/live-favourites";
import type { PublicUser } from "@/lib/services/auth";
import type { Subscription } from "@/types/marketplace";

interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  subscription: Subscription | null;
  isSubscribed: boolean;
  daysRemaining: number;
  refresh: () => void;
  login: (identifier: string, password: string) => Promise<PublicUser>;
  signup: (input: LiveSignupInput) => Promise<PublicUser>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Starts null/loading on both server and first client paint — the server
  // has no localStorage to read, so seeding user state from it during the
  // initial render (even via a lazy useState initializer) would make the
  // client's first paint disagree with the SSR-ed HTML and trigger a
  // hydration mismatch. Synced from localStorage right after mount instead.
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<Subscription | null>(null);

  const refresh = useCallback(() => {
    const current = getCurrentCustomer();
    setUser(current);
    setSubscription(current ? getActiveSubscription(current.id, current.country) : null);
  }, []);

  useEffect(() => {
    // Intentional one-time sync from an external source (localStorage) that
    // isn't available during SSR, not state derivable from props/state
    // during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    setLoading(false);
  }, [refresh]);

  // Validates the stored session against the real backend. A stale session
  // (the account was deleted, deactivated, or the token is otherwise no
  // longer valid) still "looks" logged in from localStorage alone — this is
  // the only way to catch that, so on finding it, the user is logged out
  // and sent home rather than left on a page that will keep failing.
  //
  // Runs once per signed-in user id, guarded by a ref rather than firing
  // on every `user` object identity change — `refresh()` re-reads a fresh
  // object from localStorage each time (even for the same account), and
  // without this guard a failed verification's own refresh() call would
  // re-trigger this same effect, looping forever against /api/customers/me.
  const verifiedUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || verifiedUserIdRef.current === user.id) return;
    verifiedUserIdRef.current = user.id;
    let cancelled = false;
    verifyCustomerSession().then((valid) => {
      if (cancelled) return;
      if (!valid) {
        clearFavouritesCache();
        refresh();
        router.push("/");
        return;
      }
      refresh();
    });
    return () => { cancelled = true; };
  }, [user, refresh, router]);

  // Real backend only logs in by email (no phone-login support on the
  // customer side yet) — passed straight through either way.
  const login = useCallback(
    async (identifier: string, password: string) => {
      const next = await loginCustomer(identifier, password);
      refresh();
      return next;
    },
    [refresh],
  );

  const signup = useCallback(
    async (input: LiveSignupInput) => {
      const next = await registerCustomer(input);
      refresh();
      return next;
    },
    [refresh],
  );

  const logout = useCallback(() => {
    logoutCustomer();
    clearFavouritesCache();
    verifiedUserIdRef.current = null;
    refresh();
  }, [refresh]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      subscription,
      isSubscribed: checkSubscribed(user?.id, user?.country),
      daysRemaining: user ? getDaysRemaining(user.id, user.country) : 0,
      refresh,
      login,
      signup,
      logout,
    }),
    [user, loading, subscription, refresh, login, signup, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
