// Same-origin proxy for the live Maid Finder BE's public plan list — see
// src/app/api/providers/list/route.ts for why this exists (CORS).
import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/api-client";
import { cleanBody, fetchUpstream } from "@/lib/api-proxy";
import { isCountryCode } from "@/lib/countries";

export async function GET(request: NextRequest) {
  const country = request.nextUrl.searchParams.get("country")?.toUpperCase();
  const qs = isCountryCode(country) ? `?country=${country}` : "";
  try {
    const upstream = await fetchUpstream(`${API_BASE_URL}/api/v1/plans${qs}`, {
      cache: "no-store",
    });
    const data = await upstream.json();
    return NextResponse.json(cleanBody(data), { status: upstream.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not reach the plans service." },
      { status: 502 }
    );
  }
}
