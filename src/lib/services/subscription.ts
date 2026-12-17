"use client";

import { readJson, writeJson, STORAGE_KEYS } from "@/lib/services/storage";
import { isCountryCode, type CountryCode } from "@/lib/countries";
import type { Plan, Subscription } from "@/types/marketplace";

type SubscriptionMap = Record<string, Subscription>;

function getAll(): SubscriptionMap {
  return readJson<SubscriptionMap>(STORAGE_KEYS.subscriptions, {});
}

function saveAll(map: SubscriptionMap): void {
  writeJson(STORAGE_KEYS.subscriptions, map);
}

export function getActiveSubscription(userId: string, country?: CountryCode): Subscription | null {
  const sub = getAll()[userId];
  if (!sub) return null;
  if (new Date(sub.endDate).getTime() < Date.now()) return null;
  if (country && sub.country && sub.country !== country) return null;
  return sub;
}

export function isSubscribed(userId: string | null | undefined, country?: CountryCode): boolean {
  if (!userId) return false;
  return getActiveSubscription(userId, country) !== null;
}

export function getDaysRemaining(userId: string, country?: CountryCode): number {
  const sub = getActiveSubscription(userId, country);
  if (!sub) return 0;
  const ms = new Date(sub.endDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
}

/** Activates a plan for the user, extending an already-active plan's expiry rather than overwriting it. */
export function activatePlan(userId: string, plan: Plan, country?: CountryCode): Subscription {
  const map = getAll();
  const existing = map[userId];
  const now = new Date();
  const sameCountry = !country || !existing?.country || existing.country === country;
  const hasActive = sameCountry && existing && new Date(existing.endDate).getTime() > now.getTime();
  const base = hasActive ? new Date(existing.endDate) : now;

  const end = new Date(base);
  end.setDate(end.getDate() + plan.durationDays);

  const subscription: Subscription = {
    userId,
    planId: plan.id,
    planName: plan.name,
    country: country ?? existing?.country,
    startDate: hasActive ? existing.startDate : now.toISOString(),
    endDate: end.toISOString(),
  };

  map[userId] = subscription;
  saveAll(map);
  return subscription;
}

export interface BackendActiveSubscription {
  planId?: string | null;
  planName?: string;
  country?: string;
  startsAt?: string;
  expiresAt?: string;
  isActive?: boolean;
}

/** Mirrors the backend's active subscription for this user (or clears a stale local one). */
export function syncBackendSubscription(
  userId: string,
  activePlan: BackendActiveSubscription | null | undefined,
  fallbackCountry?: CountryCode
): void {
  const map = getAll();
  if (!activePlan || activePlan.isActive === false || !activePlan.expiresAt || new Date(activePlan.expiresAt).getTime() <= Date.now()) {
    if (map[userId]) {
      delete map[userId];
      saveAll(map);
    }
    return;
  }
  const subCountry = isCountryCode(activePlan.country?.toUpperCase())
    ? (activePlan.country!.toUpperCase() as CountryCode)
    : fallbackCountry;
  map[userId] = {
    userId,
    planId: activePlan.planId ? String(activePlan.planId) : "",
    planName: activePlan.planName || "Membership",
    country: subCountry,
    startDate: activePlan.startsAt || new Date().toISOString(),
    endDate: activePlan.expiresAt,
  };
  saveAll(map);
}
