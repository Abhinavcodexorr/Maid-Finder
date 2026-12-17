import type { CountryCode } from "@/lib/countries";

// Fresh domain types for the Help Zone marketplace rebuild.
// Kept separate from src/types/index.ts (the old booking-flow model) so the
// two can coexist while pages are migrated screen by screen.

export type Gender = "male" | "female";
export type AvailabilityType = "full-time" | "part-time" | "hourly" | "live-in" | "one-time";
export type StayOption = "live-in" | "live-out";
export type PriceUnit = "per month" | "per visit" | "per hour";

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  shortDescription: string;
  skills: string[];
}

export interface Provider {
  id: string;
  firstName: string;
  lastName: string;
  photo?: string;
  categoryId: string;
  categoryIds?: string[];
  skills: string[];
  experienceYears: number;
  gender: Gender;
  age: number;
  languages: string[];
  area: string;
  city: string;
  state?: string;
  country?: CountryCode;
  countryCode?: string;
  /** Where the provider works; absent until the backend stores it (older registrations). */
  latitude?: number;
  longitude?: number;
  /** Set by the "near me" ranking: straight-line km from the visitor's chosen location. */
  distanceKm?: number;
  availabilityType: AvailabilityType;
  /** Exact daily hours or shift filled by provider/admin (e.g. "2-4 hours"). */
  workingHours?: string;
  hourlyRate?: number;
  /** Whether they work at the employer's home, come in daily, or both. Empty when not set. */
  stay?: StayOption[];
  price: number;
  priceUnit: PriceUnit;
  phone: string;
  about: string;
  verified: boolean;
  /** Absent for live providers — the real API has no rating/review system yet. */
  rating?: number;
  joinedDate: string;
  /** Optional live-API extras; the profile page only shows the ones that are present. */
  education?: string;
  nationality?: string;
  introVideoUrl?: string;
  previousWork?: { title?: string; city?: string; years?: string; familySize?: string };
}

/** Provider shape after masking — price/phone absent unless the viewer has access. */
export type MaskedProvider = Omit<Provider, "price" | "phone"> & {
  price: number | null;
  phone: string | null;
  priceMasked: string;
  phoneMasked: string;
};

export interface ProviderFilters {
  q?: string;
  categorySlug?: string;
  categoryIds?: string[];
  area?: string;
  experience?: "0-1" | "1-3" | "3-5" | "5+";
  availabilityType?: AvailabilityType;
  /** Hour bucket or custom hours string (e.g. "1-2", "2-4", "4-6", "8+", "3 hours"). */
  workingHours?: string;
  stay?: StayOption;
  gender?: Gender;
  minAge?: number;
  maxAge?: number;
  languages?: string[];
  skills?: string[];
  verifiedOnly?: boolean;
  sort?: "nearest" | "newest" | "experience" | "rating" | "price-asc" | "price-desc";
  page?: number;
  pageSize?: number;
}

export interface Plan {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  durationDays: number;
  isPopular?: boolean;
  description?: string;
  features: string[];
}

export type PaymentMode = "UPI" | "Card" | "Netbanking";
export type PaymentStatus = "success" | "failed";

export interface Payment {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  amount: number;
  mode: PaymentMode;
  status: PaymentStatus;
  createdAt: string;
}

export interface Subscription {
  userId: string;
  planId: string;
  planName: string;
  country?: CountryCode;
  startDate: string;
  endDate: string;
}

export interface MockUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country?: CountryCode;
  password: string;
  role: "user" | "admin";
  lookingFor: string[];
  preferredArea?: string;
  requirementType?: AvailabilityType;
  onboardingDismissed?: boolean;
  createdAt: string;
}

export interface Testimonial {
  id: string;
  name: string;
  area: string;
  text: string;
  rating: number;
  avatar?: string;
}

export interface Faq {
  question: string;
  answer: string;
}

export interface ContactViewRecord {
  userId: string;
  providerId: string;
  viewedAt: string;
}

