"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_RADIUS_KM, type UserLocation } from "@/lib/geo";
import { COUNTRIES, DEFAULT_COUNTRY, isCountryCode, type CountryCode } from "@/lib/countries";
import type { GeolocatorLocation } from "geolocator";

const COUNTRY_KEY = "helpzone_user_country";
const LOCATION_KEY = "helpzone_user_location";
const RADIUS_KEY = "helpzone_user_radius";
const DISMISSED_KEY = "helpzone_location_prompt_dismissed";

interface LocationContextValue {
  country: CountryCode;
  setCountry: (code: CountryCode) => void;
  location: UserLocation | null;
  /** Search radius in km, or null for "any distance". */
  radiusKm: number | null;
  /** True once saved values have been read from the browser, so UI doesn't flash the "ask" prompt first. */
  ready: boolean;
  promptDismissed: boolean;
  busy: boolean;
  error: string;
  detectFromDevice: () => Promise<boolean>;
  setFromPincode: (pincode: string) => Promise<boolean>;
  /** A postal/pin code or a place name such as "Dubai", "Sydney" or "Hyderabad". */
  setFromQuery: (text: string) => Promise<boolean>;
  setRadiusKm: (radius: number | null) => void;
  clear: () => void;
  dismissPrompt: () => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

interface PlaceResponse {
  success: boolean;
  lat?: number;
  lng?: number;
  city?: string;
  state?: string;
  pincode?: string;
  countryCode?: string;
  message?: string;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be blocked (private mode); the choice then lasts for this visit only.
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const [country, setCountryState] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [radiusKm, setRadius] = useState<number | null>(DEFAULT_RADIUS_KM);
  const [ready, setReady] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Saved values can only be read in the browser, after hydration (reading them during the first render would not match the server's HTML).
  useEffect(() => {
    const savedCountry = readJson<string>(COUNTRY_KEY);
    if (isCountryCode(savedCountry)) setCountryState(savedCountry);
    setLocation(readJson<UserLocation>(LOCATION_KEY));
    const savedRadius = readJson<{ km: number | null }>(RADIUS_KEY);
    if (savedRadius) setRadius(savedRadius.km);
    setPromptDismissed(readJson<boolean>(DISMISSED_KEY) === true);
    setReady(true);
  }, []);

  const setCountry = useCallback((next: CountryCode) => {
    setCountryState(next);
    writeJson(COUNTRY_KEY, next);
    setError("");
    // Drop a saved city/pin from another country so its coordinates don't hide providers in the new country.
    setLocation((prev) => {
      if (!prev || prev.countryCode === next) return prev;
      try {
        window.localStorage.removeItem(LOCATION_KEY);
      } catch {
        // ignore storage errors
      }
      return null;
    });
  }, []);

  const save = useCallback((next: UserLocation) => {
    if (next.countryCode && isCountryCode(next.countryCode)) {
      setCountryState(next.countryCode);
      writeJson(COUNTRY_KEY, next.countryCode);
    }
    setLocation(next);
    writeJson(LOCATION_KEY, next);
    setPromptDismissed(true);
    writeJson(DISMISSED_KEY, true);
  }, []);

  const lookup = useCallback(async (query: string): Promise<PlaceResponse> => {
    const response = await fetch(`/api/geo/locate?${query}`);
    return (await response.json().catch(() => ({ success: false }))) as PlaceResponse;
  }, []);

  // Device location comes from the `geolocator` package: it asks the browser first (the Allow popup) and,
  // if that is blocked or unavailable, falls back to an approximate city from the visitor's IP address.
  const detectFromDevice = useCallback(async () => {
    setError("");
    setBusy(true);
    try {
      const geolocator = (await import("geolocator")).default;
      let detectedCountry: CountryCode | undefined;
      geolocator.setGeoIPSource({
        provider: "ipwho.is",
        url: "https://ipwho.is/",
        xhr: true,
        schema: (r) => {
          const code = typeof r.country_code === "string" ? r.country_code.toUpperCase() : "";
          if (isCountryCode(code)) detectedCountry = code;
          return {
            coords: { latitude: r.latitude, longitude: r.longitude },
            address: { city: r.city, state: r.region, postalCode: r.postal },
          };
        },
      });
      const found = await new Promise<GeolocatorLocation | null>((resolve) => {
        geolocator.locate(
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000, fallbackToIP: true, addressLookup: false },
          (err, loc) => resolve(err ? null : loc)
        );
      });
      const lat = found?.coords?.latitude;
      const lng = found?.coords?.longitude;
      if (!found || typeof lat !== "number" || typeof lng !== "number" || Number.isNaN(lat) || Number.isNaN(lng)) {
        setError("We couldn't work out your location. Type a city or area instead.");
        return false;
      }

      if (found.provider) {
        // IP result: the package already returned the place name and country_code.
        save({
          lat,
          lng,
          city: found.address?.city ?? "",
          state: found.address?.state ?? "",
          pincode: found.address?.postalCode || undefined,
          countryCode: detectedCountry,
        });
      } else {
        // Device result: use the coordinates straight away, then name the place (and country) when the lookup returns.
        save({ lat, lng, city: "", state: "" });
        lookup(`lat=${lat}&lng=${lng}`)
          .then((place) => {
            if (place.success) {
              const cc = isCountryCode(place.countryCode) ? place.countryCode : undefined;
              save({ lat, lng, city: place.city ?? "", state: place.state ?? "", pincode: place.pincode || undefined, countryCode: cc });
            }
          })
          .catch(() => {});
      }
      return true;
    } catch {
      setError("We couldn't work out your location. Type a city or area instead.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [lookup, save]);

  const setFromPincode = useCallback(
    async (pincode: string) => {
      setError("");
      const cfg = COUNTRIES[country];
      if (!cfg.postalLength || !new RegExp(`^\\d{${cfg.postalLength}}$`).test(pincode)) {
        setError(cfg.postalLength ? `Enter a valid ${cfg.postalLength}-digit ${cfg.postalLabel.toLowerCase()}.` : "Enter a city or area name.");
        return false;
      }
      setBusy(true);
      try {
        const place = await lookup(`pincode=${pincode}&country=${country}`);
        if (!place.success || place.lat === undefined || place.lng === undefined) {
          setError(`We couldn't find that ${cfg.postalLabel.toLowerCase()}.`);
          return false;
        }
        save({ lat: place.lat, lng: place.lng, city: place.city ?? "", state: place.state ?? "", pincode, countryCode: country });
        return true;
      } catch {
        setError("Couldn't look that up right now. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [country, lookup, save]
  );

  const setFromQuery = useCallback(
    async (text: string) => {
      const value = text.trim();
      const cfg = COUNTRIES[country];
      if (cfg.postalLength && new RegExp(`^\\d{${cfg.postalLength}}$`).test(value)) return setFromPincode(value);
      setError("");
      if (value.length < 3) {
        setError(cfg.postalLength ? `Enter a city, area or ${cfg.postalLength}-digit ${cfg.postalLabel.toLowerCase()}.` : "Enter a city or area name.");
        return false;
      }
      setBusy(true);
      try {
        let place = await lookup(`q=${encodeURIComponent(value)}&country=${country}`);
        // If not found in the active country (e.g. visitor typed "Dubai" or "Sydney" while India is selected),
        // check across all supported countries and switch automatically when matched.
        if (!place.success || place.lat === undefined || place.lng === undefined) {
          place = await lookup(`q=${encodeURIComponent(value)}&country=all`);
        }
        if (!place.success || place.lat === undefined || place.lng === undefined) {
          setError("We couldn't find that place.");
          return false;
        }
        const resolvedCountry = isCountryCode(place.countryCode) ? place.countryCode : country;
        save({
          lat: place.lat,
          lng: place.lng,
          city: place.city || value,
          state: place.state ?? "",
          pincode: place.pincode || undefined,
          countryCode: resolvedCountry,
        });
        return true;
      } catch {
        setError("Couldn't look that up right now. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [country, lookup, save, setFromPincode]
  );

  const setRadiusKm = useCallback((km: number | null) => {
    setRadius(km);
    writeJson(RADIUS_KEY, { km });
  }, []);

  const clear = useCallback(() => {
    setLocation(null);
    setError("");
    try {
      window.localStorage.removeItem(LOCATION_KEY);
    } catch {
      // nothing saved to remove
    }
  }, []);

  const dismissPrompt = useCallback(() => {
    setPromptDismissed(true);
    writeJson(DISMISSED_KEY, true);
  }, []);

  const value = useMemo(
    () => ({ country, setCountry, location, radiusKm, ready, promptDismissed, busy, error, detectFromDevice, setFromPincode, setFromQuery, setRadiusKm, clear, dismissPrompt }),
    [country, setCountry, location, radiusKm, ready, promptDismissed, busy, error, detectFromDevice, setFromPincode, setFromQuery, setRadiusKm, clear, dismissPrompt]
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be used inside LocationProvider");
  return ctx;
}
