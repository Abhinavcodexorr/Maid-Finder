"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { DEFAULT_RADIUS_KM, type UserLocation } from "@/lib/geo";
import { COUNTRIES, DEFAULT_COUNTRY, isCountryCode, type CountryCode } from "@/lib/countries";
import { fetchLiveProviders } from "@/lib/services/live-providers";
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
  const { user } = useAuth();
  // A signed-in customer's phone signup country is the root source of truth for all data & plans.
  const userCountry = user?.country && isCountryCode(user.country) ? user.country : null;

  const [detectedCountry, setDetectedCountry] = useState<CountryCode>(DEFAULT_COUNTRY);
  const [savedLocation, setSavedLocation] = useState<UserLocation | null>(null);
  const [radiusKm, setRadius] = useState<number | null>(DEFAULT_RADIUS_KM);
  const [ready, setReady] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const country: CountryCode = userCountry ?? detectedCountry;

  // Never apply a saved city/coordinates from a different country (e.g. India GPS coords while signed in as UAE).
  const location = useMemo(() => {
    if (!savedLocation) return null;
    if (savedLocation.countryCode && savedLocation.countryCode !== country) return null;
    return savedLocation;
  }, [savedLocation, country]);

  // Saved values can only be read in the browser, after hydration (reading them during the first render would not match the server's HTML).
  useEffect(() => {
    const storedCountry = readJson<string>(COUNTRY_KEY);
    if (isCountryCode(storedCountry)) setDetectedCountry(storedCountry);
    setSavedLocation(readJson<UserLocation>(LOCATION_KEY));
    const savedRadius = readJson<{ km: number | null }>(RADIUS_KEY);
    if (savedRadius) setRadius(savedRadius.km);
    setPromptDismissed(readJson<boolean>(DISMISSED_KEY) === true);
    setReady(true);
  }, []);

  const setCountry = useCallback(
    (next: CountryCode) => {
      if (userCountry) return;
      setDetectedCountry(next);
      writeJson(COUNTRY_KEY, next);
      setError("");
      setSavedLocation((prev) => {
        if (!prev || prev.countryCode === next) return prev;
        try {
          window.localStorage.removeItem(LOCATION_KEY);
        } catch {
          // ignore storage errors
        }
        return null;
      });
    },
    [userCountry]
  );

  const save = useCallback(
    (next: UserLocation) => {
      if (!userCountry && next.countryCode && isCountryCode(next.countryCode)) {
        setDetectedCountry(next.countryCode);
        writeJson(COUNTRY_KEY, next.countryCode);
      }
      if (userCountry && next.countryCode && next.countryCode !== userCountry) {
        return;
      }
      setSavedLocation(next);
      writeJson(LOCATION_KEY, next);
      setPromptDismissed(true);
      writeJson(DISMISSED_KEY, true);
    },
    [userCountry]
  );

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
      let detectedIpCountry: CountryCode | undefined;
      geolocator.setGeoIPSource({
        provider: "ipwho.is",
        url: "https://ipwho.is/",
        xhr: true,
        schema: (r) => {
          const code = typeof r.country_code === "string" ? r.country_code.toUpperCase() : "";
          if (isCountryCode(code)) detectedIpCountry = code;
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
        // IP result: if signed in with a different root country, do not apply foreign IP coordinates.
        if (userCountry && detectedIpCountry && detectedIpCountry !== userCountry) {
          setError(`Enter a city in ${COUNTRIES[userCountry].name} to filter by distance.`);
          return false;
        }
        save({
          lat,
          lng,
          city: found.address?.city ?? "",
          state: found.address?.state ?? "",
          pincode: found.address?.postalCode || undefined,
          countryCode: detectedIpCountry ?? userCountry ?? undefined,
        });
      } else {
        // Device GPS result: resolve place name & countryCode before applying if signed in, or immediately for guests.
        if (!userCountry) {
          save({ lat, lng, city: "", state: "" });
        }
        const place = await lookup(`lat=${lat}&lng=${lng}`).catch(() => ({ success: false } as PlaceResponse));
        if (place.success) {
          const cc = isCountryCode(place.countryCode) ? place.countryCode : undefined;
          if (userCountry && cc && cc !== userCountry) {
            setError(`Your device is outside ${COUNTRIES[userCountry].name}. Search a city in ${COUNTRIES[userCountry].name} instead.`);
            return false;
          }
          save({
            lat,
            lng,
            city: place.city ?? "",
            state: place.state ?? "",
            pincode: place.pincode || undefined,
            countryCode: cc ?? userCountry ?? undefined,
          });
        }
      }
      return true;
    } catch {
      setError("We couldn't work out your location. Type a city or area instead.");
      return false;
    } finally {
      setBusy(false);
    }
  }, [lookup, save, userCountry]);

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
        // Only search across other countries when the visitor is not locked to a signed-in root country.
        if (!userCountry && (!place.success || place.lat === undefined || place.lng === undefined)) {
          place = await lookup(`q=${encodeURIComponent(value)}&country=all`);
        }
        if (!place.success || place.lat === undefined || place.lng === undefined) {
          // Fallback: match against registered providers in this country so valid provider cities/areas never error.
          const providers = await fetchLiveProviders(country).catch(() => []);
          const needle = value.toLowerCase();
          const matched = providers.find((p) =>
            [p.city, p.area, p.state].some((f) => f && (f.toLowerCase() === needle || f.toLowerCase().includes(needle) || needle.includes(f.toLowerCase())))
          );
          if (matched) {
            const matchedCity = matched.city || matched.area || value;
            const matchedState = matched.state && matched.state.toLowerCase() !== matchedCity.toLowerCase() ? matched.state : "";
            save({
              lat: matched.latitude,
              lng: matched.longitude,
              city: matchedCity,
              state: matchedState,
              countryCode: country,
            });
            return true;
          }
          setError("We couldn't find that place.");
          return false;
        }
        const resolvedCountry = isCountryCode(place.countryCode) ? place.countryCode : country;
        const resolvedCity = place.city || (place.state ? "" : value);
        const resolvedState = place.state && place.state.toLowerCase() !== resolvedCity.toLowerCase() ? place.state : "";
        save({
          lat: place.lat,
          lng: place.lng,
          city: resolvedCity || resolvedState || value,
          state: resolvedCity ? resolvedState : "",
          pincode: place.pincode || undefined,
          countryCode: userCountry ?? resolvedCountry,
        });
        return true;
      } catch {
        setError("Couldn't look that up right now. Please try again.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [country, lookup, save, setFromPincode, userCountry]
  );

  const setRadiusKm = useCallback((km: number | null) => {
    setRadius(km);
    writeJson(RADIUS_KEY, { km });
  }, []);

  const clear = useCallback(() => {
    setSavedLocation(null);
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
