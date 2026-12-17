"use client";

// Bridges the real Maid Finder BE customer (user) API into the frontend's
// existing PublicUser shape, so AuthContext and every page that already
// reads `user` from useAuth() keep working unchanged.

import { ApiError } from "@/lib/api-client";
import { readJson, writeJson, removeKey, STORAGE_KEYS } from "@/lib/services/storage";
import { isCountryCode, type CountryCode } from "@/lib/countries";
import { syncBackendSubscription, type BackendActiveSubscription } from "@/lib/services/subscription";
import type { PublicUser } from "@/lib/services/auth";

interface ApiCustomer {
  id?: string;
  _id?: string;
  email: string;
  name?: string;
  phone?: string;
  emirate?: string;
  address?: string;
  country?: string;
}

interface AuthResponse {
  success: boolean;
  message?: string;
  token: string;
  user: ApiCustomer;
}

function mapApiCustomerToPublicUser(raw: ApiCustomer): PublicUser {
  const [firstName, ...rest] = (raw.name || "Customer").trim().split(/\s+/);
  const rawCountry = raw.country?.toUpperCase();
  return {
    id: String(raw.id || raw._id || ""),
    firstName: firstName || "Customer",
    lastName: rest.join(" "),
    email: raw.email,
    phone: raw.phone || "",
    country: isCountryCode(rawCountry) ? rawCountry : undefined,
    role: "user",
    lookingFor: [],
    preferredArea: raw.emirate || raw.address || undefined,
    onboardingDismissed: false,
    createdAt: new Date().toISOString(),
  };
}

async function syncCustomerSubscription(userId: string, token: string, userCountry?: CountryCode): Promise<void> {
  try {
    const response = await fetch("/api/customers/subscription", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return;
    const body = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: { activePlan?: BackendActiveSubscription | null };
    } | null;
    if (!body?.success) return;
    syncBackendSubscription(userId, body.data?.activePlan ?? null, userCountry);
  } catch {
    // Best-effort sync; keep existing state on transient errors.
  }
}

async function postJson(path: string, body: unknown): Promise<AuthResponse> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new ApiError(data?.message || `Request failed with status ${response.status}`, response.status, data);
  }
  return data as AuthResponse;
}

function persist(result: AuthResponse): PublicUser {
  const user = mapApiCustomerToPublicUser(result.user);
  writeJson(STORAGE_KEYS.customerToken, result.token);
  writeJson(STORAGE_KEYS.customerUser, user);
  return user;
}

export interface LiveSignupInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  country?: CountryCode;
}

export async function registerCustomer(input: LiveSignupInput): Promise<PublicUser> {
  const result = await postJson("/api/customers/register", {
    name: `${input.firstName.trim()} ${input.lastName.trim()}`.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    password: input.password,
    ...(input.country && { country: input.country }),
  });
  const user = persist(result);
  syncBackendSubscription(user.id, null, user.country);
  return user;
}

/** Saves the customer's location and interests on the real backend (shown in the admin panel). Best effort. */
export async function saveLiveCustomerProfile(profile: {
  city?: string;
  state?: string;
  lookingFor?: string[];
  requirementType?: string;
}): Promise<void> {
  const token = getCustomerToken();
  if (!token) return;
  await fetch("/api/customers/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(profile),
  }).catch(() => undefined);
}

export async function loginCustomer(email: string, password: string): Promise<PublicUser> {
  const result = await postJson("/api/customers/login", {
    email: email.trim().toLowerCase(),
    password,
  });
  const user = persist(result);
  await syncCustomerSubscription(user.id, result.token, user.country);
  return user;
}

export function getCurrentCustomer(): PublicUser | null {
  return readJson<PublicUser | null>(STORAGE_KEYS.customerUser, null);
}

export function getCustomerToken(): string | null {
  return readJson<string | null>(STORAGE_KEYS.customerToken, null);
}

export function logoutCustomer(): void {
  removeKey(STORAGE_KEYS.customerToken);
  removeKey(STORAGE_KEYS.customerUser);
}

/**
 * Checks the stored session against the real backend (GET /api/v1/user/me) and syncs the
 * user's root country and active country-specific subscription.
 */
export async function verifyCustomerSession(): Promise<boolean> {
  const token = getCustomerToken();
  if (!token) return false;
  try {
    const response = await fetch("/api/customers/me", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (response.status === 401) {
      logoutCustomer();
      return false;
    }
    if (response.ok) {
      const body = (await response.json().catch(() => null)) as { success?: boolean; user?: ApiCustomer } | null;
      if (body?.success && body.user) {
        const current = getCurrentCustomer();
        const fresh = mapApiCustomerToPublicUser(body.user);
        const merged: PublicUser = {
          ...(current ?? fresh),
          ...fresh,
          id: fresh.id || current?.id || "",
          country: fresh.country ?? current?.country,
        };
        writeJson(STORAGE_KEYS.customerUser, merged);
        if (merged.id) await syncCustomerSubscription(merged.id, token, merged.country);
      }
    }
    return true;
  } catch {
    return true;
  }
}
