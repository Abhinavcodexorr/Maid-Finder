// Same-origin proxy for the live Maid Finder BE's public service catalog —
// see src/app/api/providers/list/route.ts for why this exists (CORS).
import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/api-client";
import { cleanBody, fetchUpstream } from "@/lib/api-proxy";
import { isCountryCode } from "@/lib/countries";

export async function GET(request: NextRequest) {
  // Services belong to a country on the backend; without one it serves the default (India).
  const country = request.nextUrl.searchParams.get("country")?.toUpperCase();
  const onlyWithProviders = request.nextUrl.searchParams.get("onlyWithProviders");
  const query = new URLSearchParams();
  if (isCountryCode(country)) query.set("country", country);
  if (onlyWithProviders === "1" || onlyWithProviders === "true") query.set("onlyWithProviders", "1");
  const qs = query.toString() ? `?${query.toString()}` : "";
  try {
    const upstream = await fetchUpstream(`${API_BASE_URL}/api/v1/services${qs}`, {
      cache: "no-store",
    });
    const data = await upstream.json();
    return NextResponse.json(cleanBody(data), { status: upstream.status });
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not reach the services catalog." },
      { status: 502 }
    );
  }
}
