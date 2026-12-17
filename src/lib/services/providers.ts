import { PROVIDERS } from "@/data/providers";
import { formatMoney, maskedPhone, maskedPrice } from "@/lib/countries";
import type { MaskedProvider, Provider, ProviderFilters } from "@/types/marketplace";

const EXPERIENCE_RANGES: Record<NonNullable<ProviderFilters["experience"]>, [number, number]> = {
  "0-1": [0, 1],
  "1-3": [1, 3],
  "3-5": [3, 5],
  "5+": [5, Infinity],
};

function parseHourRange(text?: string): [number, number] | null {
  if (!text) return null;
  const s = text.trim().toLowerCase();
  if (!s) return null;
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return [Math.min(a, b), Math.max(a, b)];
  }
  const plusMatch = s.match(/(\d+(?:\.\d+)?)\s*\+/);
  if (plusMatch) {
    return [Number(plusMatch[1]), 24];
  }
  const singleMatch = s.match(/\d+(?:\.\d+)?/);
  if (singleMatch) {
    const v = Number(singleMatch[0]);
    return [v, v];
  }
  if (s.includes("full")) return [8, 12];
  if (s.includes("part")) return [2, 4];
  if (s.includes("live")) return [12, 24];
  return null;
}

function defaultRangeForAvailability(availability: Provider["availabilityType"]): [number, number] | null {
  if (availability === "part-time" || availability === "hourly") return [2, 4];
  if (availability === "full-time") return [8, 10];
  if (availability === "live-in") return [12, 24];
  return null;
}

/**
 * Masks price/phone unless the viewer has an active plan. In this
 * frontend-only build the check happens here (not just CSS) so the exact
 * same function signature can later be moved server-side without pages
 * needing to change — they only ever see the masked shape unless unlocked.
 */
export function maskProvider(provider: Provider, hasAccess: boolean, fallbackCountry?: string): MaskedProvider {
  const country = provider.country ?? fallbackCountry;
  const priceMasked = maskedPrice(country);
  const phoneMasked = maskedPhone(country);

  if (hasAccess) {
    return {
      ...provider,
      price: provider.price,
      phone: provider.phone,
      priceMasked: `${formatMoney(provider.price, country)} ${provider.priceUnit}`,
      phoneMasked: provider.phone,
    };
  }

  return {
    ...provider,
    price: null,
    phone: null,
    priceMasked,
    phoneMasked,
  };
}

import { CATEGORIES } from "@/data/categories";

function matchesFilters(p: Provider, filters: ProviderFilters): boolean {
  // 1. Resolve categoryIds and categorySlug
  const targetCategoryIds = new Set<string>();
  if (filters.categoryIds && filters.categoryIds.length > 0) {
    for (const cid of filters.categoryIds) {
      if (cid.startsWith("cat-")) {
        targetCategoryIds.add(cid);
      } else {
        const matched = CATEGORIES.find(
          (c) => c.slug === cid || c.id === cid || c.name.toLowerCase() === cid.toLowerCase()
        );
        if (matched) targetCategoryIds.add(matched.id);
        else targetCategoryIds.add(cid);
      }
    }
  }
  if (filters.categorySlug) {
    const matched = CATEGORIES.find(
      (c) => c.slug === filters.categorySlug || c.id === filters.categorySlug
    );
    if (matched) targetCategoryIds.add(matched.id);
  }
  const providerCats = p.categoryIds?.length ? p.categoryIds : [p.categoryId];
  if (targetCategoryIds.size > 0 && !providerCats.some((id) => targetCategoryIds.has(id))) return false;

  // 2. Keyword search (q)
  if (filters.q && filters.q.trim()) {
    const query = filters.q.trim().toLowerCase();
    const cat = CATEGORIES.find((c) => c.id === p.categoryId);
    const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
    const matchesName = fullName.includes(query);
    const matchesCategory = cat
      ? cat.name.toLowerCase().includes(query) || cat.slug.toLowerCase().includes(query)
      : false;
    const matchesSkills = p.skills.some((s) => s.toLowerCase().includes(query));
    const matchesLocation = p.area.toLowerCase().includes(query) || p.city.toLowerCase().includes(query);
    const matchesAbout = p.about.toLowerCase().includes(query);
    if (!matchesName && !matchesCategory && !matchesSkills && !matchesLocation && !matchesAbout) {
      return false;
    }
  }

  // 3. Area / City matching
  if (filters.area && filters.area.trim()) {
    const areaQuery = filters.area.trim().toLowerCase();
    const areaMatch =
      p.area.toLowerCase().includes(areaQuery) || p.city.toLowerCase().includes(areaQuery);
    if (!areaMatch) return false;
  }

  // 4. Experience range
  if (filters.experience) {
    const [min, max] = EXPERIENCE_RANGES[filters.experience];
    if (p.experienceYears < min || p.experienceYears > max) return false;
  }

  // 5. Availability / Schedule type
  if (filters.availabilityType) {
    const isHourlyMatch = filters.availabilityType === "hourly" && p.priceUnit === "per hour";
    if (p.availabilityType !== filters.availabilityType && !isHourlyMatch) return false;
  }

  // 5b. Daily working hours filter (e.g. "1-2", "2-4", "4-6", "8+", or custom like "3")
  if (filters.workingHours && filters.workingHours.trim()) {
    const query = filters.workingHours.trim().toLowerCase();
    const targetRange = parseHourRange(query);
    const providerRange = parseHourRange(p.workingHours) ?? defaultRangeForAvailability(p.availabilityType);
    if (targetRange && providerRange) {
      const overlaps = providerRange[0] <= targetRange[1] && providerRange[1] >= targetRange[0];
      if (!overlaps) return false;
    } else if (!(p.workingHours ?? "").toLowerCase().includes(query)) {
      return false;
    }
  }

  if (filters.stay && !(p.stay ?? []).includes(filters.stay)) return false;

  // 6. Gender
  if (filters.gender && p.gender !== filters.gender) return false;

  // 7. Age
  if (filters.minAge !== undefined && p.age < filters.minAge) return false;
  if (filters.maxAge !== undefined && p.age > filters.maxAge) return false;

  // 8. Languages & Skills
  if (filters.languages && filters.languages.length > 0 && !filters.languages.some((l) => p.languages.includes(l))) {
    return false;
  }
  if (filters.skills && filters.skills.length > 0 && !filters.skills.some((s) => p.skills.includes(s))) {
    return false;
  }

  // 9. Verified only
  if (filters.verifiedOnly && !p.verified) return false;

  return true;
}

function sortProviders(list: Provider[], sort: ProviderFilters["sort"]): Provider[] {
  const copy = [...list];
  switch (sort) {
    case "nearest":
      // Providers without a distance (no stored coordinates) go after the measured ones.
      return copy.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    case "experience":
      return copy.sort((a, b) => b.experienceYears - a.experienceYears);
    case "rating":
      return copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case "price-asc":
      return copy.sort((a, b) => a.price - b.price);
    case "price-desc":
      return copy.sort((a, b) => b.price - a.price);
    case "newest":
    default:
      return copy.sort((a, b) => new Date(b.joinedDate).getTime() - new Date(a.joinedDate).getTime());
  }
}

export interface ProviderSearchResult {
  items: Provider[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function getProviders(filters: ProviderFilters = {}): ProviderSearchResult {
  return getProvidersFrom(PROVIDERS, filters);
}

/** Same filter/sort/pagination as getProviders, but over any provider list — used to run it over live-fetched data instead of the mock catalog. */
export function getProvidersFrom(source: Provider[], filters: ProviderFilters = {}): ProviderSearchResult {
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 9;

  const filtered = sortProviders(source.filter((p) => matchesFilters(p, filters)), filters.sort);
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return { items, total, page, pageSize, totalPages };
}

export function getProviderById(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function getSimilarProviders(provider: Provider, limit = 3): Provider[] {
  return getSimilarProvidersFrom(PROVIDERS, provider, limit);
}

export function getSimilarProvidersFrom(source: Provider[], provider: Provider, limit = 3): Provider[] {
  const target = new Set(provider.categoryIds?.length ? provider.categoryIds : [provider.categoryId]);
  return source
    .filter((p) => {
      if (p.id === provider.id) return false;
      const cats = p.categoryIds?.length ? p.categoryIds : [p.categoryId];
      return cats.some((id) => target.has(id));
    })
    .slice(0, limit);
}

export function getFeaturedProviders(limit = 6): Provider[] {
  return getFeaturedProvidersFrom(PROVIDERS, limit);
}

/** Same "top-rated first" ordering as getFeaturedProviders, but over any provider list. Falls back to newest-first when ratings are absent (e.g. live data). */
export function getFeaturedProvidersFrom(source: Provider[], limit = 6): Provider[] {
  const hasRatings = source.some((p) => typeof p.rating === "number");
  const sorted = hasRatings
    ? [...source].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    : [...source].sort((a, b) => new Date(b.joinedDate).getTime() - new Date(a.joinedDate).getTime());
  return sorted.slice(0, limit);
}

export function getAllProviders(): Provider[] {
  return PROVIDERS;
}

// `*From` variants run the same logic over any provider array — used to
// derive filter options from the live-fetched catalog instead of the mock
// PROVIDERS constant, so e.g. the city dropdown reflects where real
// registered providers actually are.
export function getDistinctAreasFrom(source: Provider[]): string[] {
  return Array.from(new Set(source.map((p) => p.area).filter(Boolean))).sort();
}

export function getDistinctCitiesFrom(source: Provider[]): string[] {
  return Array.from(new Set(source.map((p) => p.city).filter(Boolean))).sort();
}

export function getDistinctLanguagesFrom(source: Provider[]): string[] {
  return Array.from(new Set(source.flatMap((p) => p.languages))).sort();
}


