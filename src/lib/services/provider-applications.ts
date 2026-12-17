"use client";

import { rememberCatalogNames } from "./categories";
import { ApiError } from "@/lib/api-client";
import { writeJson, STORAGE_KEYS } from "@/lib/services/storage";
import type { CountryCode } from "@/lib/countries";

/*
 * Helper (provider) registration mirrors the mobile app:
 *   1. sendProviderOtp -> verifyProviderOtp   (creates the account, returns a session token)
 *   2. completeProviderProfile                (called once per screen: details, documents, video)
 * Every completeProviderProfile call is a partial update, so each screen
 * saves its own part as the helper moves forward.
 */

export interface ProviderApplicationProvider {
  id: string;
  email?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  categoryIds?: string[];
  duration?: string;
  workingHours?: string;
  hourlyRate?: number;
  area?: string;
  city?: string;
  state?: string;
  emirate?: string;
  pincode?: string;
  mobileNumber?: string;
  imageUrl?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;
  panCardUrl?: string;
  introVideoUrl?: string;
  country?: string;
  kycDocuments?: unknown[];
  applicationStatus: "pending" | "approved" | "rejected";
}

export interface OtpSendResult {
  alreadyRegistered: boolean;
  expiresInSeconds: number;
}

export interface OtpVerifyResult {
  token: string;
  isNewAccount: boolean;
  provider: ProviderApplicationProvider;
}

/** A service from the admin-managed catalog; `key` is what providers store as their category id. */
export interface CatalogService {
  id: string;
  key: string;
  name: string;
  imageUrl?: string;
  subCategories?: Array<{ key: string; name: string }>;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new ApiError(data?.message || `Request failed with status ${response.status}`, response.status, data);
  }
  return data as T;
}

/** Step 1 of registration: text an OTP to the helper's mobile number. */
export function sendProviderOtp(mobileNumber: string, country: CountryCode = "IN"): Promise<OtpSendResult> {
  return postJson<OtpSendResult>("/api/providers/send-otp", { mobileNumber, country });
}

/** Verifies the OTP; the backend finds-or-creates the account and returns its session token. */
export async function verifyProviderOtp(mobileNumber: string, otp: string, country: CountryCode = "IN"): Promise<OtpVerifyResult> {
  const result = await postJson<OtpVerifyResult>("/api/providers/verify-otp", { mobileNumber, otp, country });
  writeJson(STORAGE_KEYS.providerSession, result.token);
  return result;
}

/** The admin-managed service catalog — used for "What work do you do?" and the home page's service tiles. */
// The catalog changes rarely and several components read it on every page: share one request.
const CATALOG_TTL_MS = 5 * 60_000;
const catalogCache = new Map<string, { at: number; promise: Promise<CatalogService[]> }>();

/** Services for a country (the default country when none is given). When `onlyWithProviders` is true, returns only services with approved providers. */
export function fetchCatalogServices(country?: CountryCode, options?: { onlyWithProviders?: boolean }): Promise<CatalogService[]> {
  const onlyWithProviders = Boolean(options?.onlyWithProviders);
  const key = `${country ?? ""}:${onlyWithProviders ? "1" : "0"}`;
  const cached = catalogCache.get(key);
  if (cached && Date.now() - cached.at < CATALOG_TTL_MS) return cached.promise;
  const params = new URLSearchParams();
  if (country) params.set("country", country);
  if (onlyWithProviders) params.set("onlyWithProviders", "1");
  const qs = params.toString() ? `?${params.toString()}` : "";
  const promise = (async () => {
    const response = await fetch(`/api/services${qs}`);
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.success) {
      throw new ApiError(data?.message || "Couldn't load services", response.status, data);
    }
    const services = data.data as CatalogService[];
    rememberCatalogNames(services);
    return services;
  })();
  catalogCache.set(key, { at: Date.now(), promise });
  promise.catch(() => { if (catalogCache.get(key)?.promise === promise) catalogCache.delete(key); });
  return promise;
}

/** Uploads an image or video to the backend's generic upload endpoint and returns its public URL. */
export async function uploadMedia(file: File, token?: string): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch("/api/upload", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: formData,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false || !data?.url) {
    const tooLarge = response.status === 413;
    throw new ApiError(
      tooLarge ? "That file is too large to upload. Try a shorter or smaller video." : data?.message || `Upload failed with status ${response.status}`,
      response.status,
      data
    );
  }
  return data.url as string;
}

/**
 * Downscales a phone-camera photo before upload — the site proxies uploads
 * through a serverless function with a small request-body limit, and a
 * full-resolution Aadhaar + PAN set can exceed it. PDFs and non-images pass
 * through untouched.
 */
export async function shrinkImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export interface CompleteProfileInput {
  token: string;
  firstName?: string;
  lastName?: string;
  area?: string;
  city?: string;
  state?: string;
  emirate?: string;
  pincode?: string;
  /** Where they work, so families can find them by distance. */
  latitude?: number;
  longitude?: number;
  /** Service keys from the catalog. */
  categoryIds?: string[];
  duration?: string;
  workingHours?: string;
  hourlyRate?: number;
  aadhaarFront?: File;
  aadhaarBack?: File;
  panCard?: File;
  /**
   * Any other government ID image (passport, driving licence …), one entry per image. Sent as `idDocuments`
   * with a matching `idProofs` list, which the backend stores in the provider's kycDocuments.
   */
  idDocuments?: Array<{ file: File; idType: string }>;
  /** The face photo taken for ID matching; becomes the profile picture. */
  photo?: File;
  country?: CountryCode;
  /** Public URL from uploadMedia() for the intro / video KYC recording. */
  introVideoUrl?: string;
}

/**
 * Saves one screen's worth of a helper's profile. Only the fields that are
 * passed are sent, so it can be called once per registration screen.
 */
export async function completeProviderProfile(input: CompleteProfileInput): Promise<void> {
  const formData = new FormData();

  const generalInfo = {
    ...(input.firstName && { firstName: input.firstName }),
    ...(input.lastName && { lastName: input.lastName }),
    ...(input.area && { area: input.area }),
    ...(input.city && { city: input.city }),
    ...(input.state && { state: input.state }),
    ...(input.emirate && { emirate: input.emirate }),
    ...(input.pincode && { pincode: input.pincode }),
    ...(input.country && { country: input.country }),
    ...(input.idDocuments?.length && { idProofs: input.idDocuments.map((d) => ({ idType: d.idType })) }),
    ...(input.latitude !== undefined && input.longitude !== undefined && { latitude: input.latitude, longitude: input.longitude }),
  };
  const workPreferences = {
    ...(input.categoryIds?.length ? { categoryIds: input.categoryIds } : {}),
    ...(input.duration !== undefined ? { duration: input.duration } : {}),
    ...(input.workingHours !== undefined ? { workingHours: input.workingHours } : {}),
    ...(input.hourlyRate !== undefined ? { hourlyRate: input.hourlyRate } : {}),
  };
  if (Object.keys(generalInfo).length) formData.append("generalInfo", JSON.stringify(generalInfo));
  if (Object.keys(workPreferences).length) formData.append("workPreferences", JSON.stringify(workPreferences));

  const documents = {
    aadhaarFront: input.aadhaarFront,
    aadhaarBack: input.aadhaarBack,
    panCard: input.panCard,
  };
  for (const [field, file] of Object.entries(documents)) {
    if (file) formData.append(field, await shrinkImage(file));
  }
  // The backend pairs the nth file with the nth entry of `idProofs`, so keep the order.
  for (const doc of input.idDocuments ?? []) formData.append("idDocuments", await shrinkImage(doc.file));
  if (input.photo) formData.append("photo", await shrinkImage(input.photo));
  if (input.introVideoUrl) formData.append("introVideoUrl", input.introVideoUrl);

  const response = await fetch("/api/providers/complete-profile", {
    method: "POST",
    headers: { Authorization: `Bearer ${input.token}` },
    body: formData,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.success === false) {
    throw new ApiError(data?.message || `Request failed with status ${response.status}`, response.status, data);
  }
}
