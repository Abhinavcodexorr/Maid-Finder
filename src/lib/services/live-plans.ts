"use client";

// Bridges the real Maid Finder BE plans API (admin-managed, GET
// /api/v1/plans for the public/active ones) into the frontend's existing
// `Plan` shape, replacing the hardcoded PLANS constant in src/data/plans.ts.

import type { Plan } from "@/types/marketplace";
import type { CountryCode } from "@/lib/countries";
import { getCustomerToken } from "@/lib/services/live-customer-auth";
import type { BackendActiveSubscription } from "@/lib/services/subscription";

interface ApiPlan {
  id?: string;
  _id?: string;
  name?: string;
  description?: string;
  price?: number;
  originalPrice?: number;
  durationDays?: number;
  features?: string[];
  isPopular?: boolean;
  isActive?: boolean;
}

interface ListResponse {
  success: boolean;
  count: number;
  data: ApiPlan[];
}

function mapApiPlanToPlan(raw: ApiPlan): Plan {
  return {
    id: raw.id || raw._id || "",
    name: raw.name || "Membership",
    price: raw.price ?? 0,
    originalPrice: raw.originalPrice,
    durationDays: raw.durationDays ?? 30,
    isPopular: raw.isPopular,
    description: raw.description,
    features: raw.features ?? [],
  };
}

/**
 * Records a purchase on the real backend so it shows up in the admin panel. Call after the payment
 * succeeds. Returns false when the customer isn't signed in to the live backend (nothing to record).
 */
export async function recordLiveSubscription(
  planId: string,
  paymentRef?: string,
  expectedPrice?: number
): Promise<{ recorded: boolean; subscription?: BackendActiveSubscription | null }> {
  const token = getCustomerToken();
  if (!token || !planId) return { recorded: false };
  const response = await fetch("/api/customers/subscription", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ planId, paymentRef, ...(expectedPrice !== undefined ? { expectedPrice } : {}) }),
  });
  const res = await response.json().catch(() => null);
  if (!response.ok || !res?.success) throw new Error(res?.message || "Couldn't record your plan. Please contact support.");
  return { recorded: true, subscription: (res.data as BackendActiveSubscription | undefined) ?? null };
}

/** Every active membership plan for the chosen country, in the order the admin set, straight from the real backend. */
export async function fetchLivePlans(country?: CountryCode): Promise<Plan[]> {
  const url = country ? `/api/plans?country=${country}` : "/api/plans";
  const response = await fetch(url, { cache: "no-store" });
  const res: ListResponse = await response.json();
  if (!res.success) throw new Error("Could not load membership plans.");
  return (res.data || []).filter((p) => p.isActive !== false).map(mapApiPlanToPlan);
}

export async function fetchLivePlanById(id: string, country?: CountryCode): Promise<Plan | null> {
  const plans = await fetchLivePlans(country);
  return plans.find((p) => p.id === id) ?? null;
}
