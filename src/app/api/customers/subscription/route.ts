// Same-origin proxy for reading and recording plan purchases on the real backend (so the admin
// panel sees them). Bearer-token protected there, so the Authorization header is forwarded.
import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/api-client";
import { cleanBody } from "@/lib/api-proxy";

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization) {
    return NextResponse.json({ success: false, message: "Not authorized." }, { status: 401 });
  }
  try {
    const upstream = await fetch(`${API_BASE_URL}/api/v1/user/subscription`, {
      headers: { Authorization: authorization },
      cache: "no-store",
    });
    const data = await upstream.json();
    return NextResponse.json(cleanBody(data), { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: "Could not reach the subscription service." }, { status: 502 });
  }
}

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  if (!authorization) {
    return NextResponse.json({ success: false, message: "Not authorized." }, { status: 401 });
  }
  try {
    const upstream = await fetch(`${API_BASE_URL}/api/v1/user/subscription`, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: await request.text(),
      cache: "no-store",
    });
    const data = await upstream.json();
    return NextResponse.json(cleanBody(data), { status: upstream.status });
  } catch {
    return NextResponse.json({ success: false, message: "Could not reach the subscription service." }, { status: 502 });
  }
}
