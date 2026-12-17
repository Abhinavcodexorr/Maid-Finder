// Turns a pincode / "city, state" into coordinates, or coordinates into a
// place name, using OpenStreetMap's free, no-key Nominatim service. It runs
// server-side because Nominatim requires an identifying User-Agent, and its
// usage policy (max ~1 request/second) is easier to respect from one place.
import { NextRequest, NextResponse } from "next/server";

const NOMINATIM = "https://nominatim.openstreetmap.org";
const HEADERS = { "User-Agent": "HelpZone/1.0 (helper and customer location lookup)", "Accept-Language": "en" };

interface NominatimAddress {
  city?: string;
  town?: string;
  municipality?: string;
  village?: string;
  suburb?: string;
  county?: string;
  state_district?: string;
  state?: string;
  administrative?: string;
  postcode?: string;
  country_code?: string;
}

function toPlace(lat: number, lng: number, address: NominatimAddress) {
  const rawCity =
    address.city ||
    address.town ||
    address.municipality ||
    address.state_district ||
    address.county ||
    address.suburb ||
    address.village ||
    address.administrative ||
    "";
  const rawState = address.state || "";
  return {
    success: true,
    lat,
    lng,
    // Avoid duplicating when city and state are identical (e.g. Dubai / South Australia).
    city: rawCity,
    state: rawState && rawState.toLowerCase() === rawCity.toLowerCase() ? "" : rawState,
    pincode: address.postcode || "",
    countryCode: address.country_code ? address.country_code.toUpperCase() : undefined,
  };
}

const SUPPORTED_COUNTRY_CODES = new Set(["in", "au", "ae"]);
const COUNTRY_NAMES: Record<string, string> = {
  in: "India",
  au: "Australia",
  ae: "United Arab Emirates",
};

async function fetchNominatim(url: string) {
  const upstream = await fetch(url, { headers: HEADERS, cache: "no-store" });
  if (!upstream.ok) return null;
  const data = await upstream.json().catch(() => null);
  const hit = Array.isArray(data) ? data[0] : data;
  return !hit || hit.error ? null : hit;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const pincode = params.get("pincode");
  const query = params.get("q");
  const lat = params.get("lat");
  const requestedCountry = params.get("country")?.toLowerCase();
  // Restricts forward searches to one supported country, or all supported countries when "all".
  const countryCode =
    requestedCountry === "all"
      ? "in,au,ae"
      : requestedCountry && SUPPORTED_COUNTRY_CODES.has(requestedCountry)
      ? requestedCountry
      : "in";
  const lng = params.get("lng");

  try {
    let hit = null;
    if (lat && lng) {
      hit = await fetchNominatim(
        `${NOMINATIM}/reverse?format=jsonv2&addressdetails=1&accept-language=en&zoom=12&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`
      );
    } else if (pincode && /^\d{4,6}$/.test(pincode)) {
      hit = await fetchNominatim(
        `${NOMINATIM}/search?format=jsonv2&addressdetails=1&accept-language=en&limit=1&countrycodes=${countryCode}&postalcode=${pincode}`
      );
    } else if (query) {
      hit = await fetchNominatim(
        `${NOMINATIM}/search?format=jsonv2&addressdetails=1&accept-language=en&limit=1&countrycodes=${countryCode}&q=${encodeURIComponent(query)}`
      );
      if (!hit && countryCode !== "in,au,ae" && COUNTRY_NAMES[countryCode]) {
        hit = await fetchNominatim(
          `${NOMINATIM}/search?format=jsonv2&addressdetails=1&accept-language=en&limit=1&q=${encodeURIComponent(`${query}, ${COUNTRY_NAMES[countryCode]}`)}`
        );
      }
    } else {
      return NextResponse.json({ success: false, message: "Send a pincode, q, or lat and lng." }, { status: 400 });
    }

    if (!hit) return NextResponse.json({ success: false, message: "Location not found." }, { status: 404 });

    return NextResponse.json(toPlace(Number(hit.lat), Number(hit.lon), hit.address ?? {}));
  } catch {
    return NextResponse.json({ success: false, message: "Could not look up that location." }, { status: 502 });
  }
}
