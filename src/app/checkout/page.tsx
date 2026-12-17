"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "@/context/LocationContext";
import { COUNTRIES, formatMoney } from "@/lib/countries";
import { fetchLivePlanById, processPayment, recordLiveSubscription } from "@/lib/services";
import { syncBackendSubscription } from "@/lib/services/subscription";
import { Icon } from "@/components/ui/icon";
import { Logo } from "@/components/ui/logo";
import { toast } from "@/components/ui/toaster";
import type { Plan } from "@/types/marketplace";
import { Shimmer } from "@/components/ui/shimmer";

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planId = searchParams.get("plan") || "";
  const redirect = searchParams.get("redirect") || "/providers";
  const { user, loading, refresh } = useAuth();
  const { country } = useLocation();
  const countryCfg = COUNTRIES[country];

  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLivePlanById(planId, country)
      .then((p) => { if (!cancelled) setPlan(p); })
      .catch(() => { if (!cancelled) setPlan(null); });
    return () => { cancelled = true; };
  }, [planId, country]);

  // Wait for the stored session to load before deciding the visitor is signed out,
  // otherwise a signed-in user is bounced to login on a refresh.
  useEffect(() => {
    if (!loading && !user) {
      router.push(`/login?redirect=${encodeURIComponent(`/checkout?plan=${planId}&redirect=${encodeURIComponent(redirect)}`)}`);
    }
  }, [loading, user, router, planId, redirect]);

  if (loading || !user || plan === undefined) {
    return (
      <div className="container-page grid gap-6 py-12 lg:grid-cols-[1.4fr_1fr]" aria-busy="true">
        <Shimmer className="h-96 rounded-3xl" />
        <Shimmer className="h-72 rounded-3xl" />
      </div>
    );
  }

  if (!plan) {
    return (
      <section className="container-page flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
        <Icon name="alert-circle" className="h-12 w-12" style={{ color: "var(--warning)" }} />
        <h1 className="font-display text-h2 mt-4">Plan not found</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>The plan you&apos;re looking for doesn&apos;t exist.</p>
        <button type="button" onClick={() => router.push("/membership")} className="btn btn-primary mt-6">
          View Plans
        </button>
      </section>
    );
  }

  const tax = Math.round(plan.price * countryCfg.taxRate);
  const total = plan.price + tax;

  const onPay = async () => {
    // Demo checkout, but still refuse an empty or malformed card so it behaves like a real form.
    const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value.trim() ?? "";
    const digits = val("card-number").replace(/\D/g, "");
    const expiry = val("expiry").match(/^(\d{2})\s*\/\s*(\d{2})$/);
    const now = new Date();
    const expired = !expiry || Number(expiry[1]) < 1 || Number(expiry[1]) > 12 || 2000 + Number(expiry[2]) < now.getFullYear() || (2000 + Number(expiry[2]) === now.getFullYear() && Number(expiry[1]) < now.getMonth() + 1);
    const problem = !val("card-name") ? "Enter the name on the card."
      : digits.length < 13 || digits.length > 19 ? "Enter a valid card number."
      : expired ? "Enter a valid expiry date (MM / YY)."
      : !/^\d{3,4}$/.test(val("cvc")) ? "Enter the 3 or 4 digit CVC."
      : null;
    if (problem) {
      toast({ title: "Check your card details", description: problem, variant: "error" });
      return;
    }
    setProcessing(true);
    try {
      // Confirm against the backend BEFORE updating local state so deactivated plans
      // or stale prices can never activate a client-side membership.
      const paymentRef = `pay-${Date.now()}`;
      const liveResult = await recordLiveSubscription(plan.id, paymentRef, plan.price);
      await new Promise((r) => setTimeout(r, 900));
      processPayment(user.id, plan, "Card", country);
      if (liveResult.recorded && liveResult.subscription) {
        syncBackendSubscription(user.id, liveResult.subscription, country);
      }
      refresh();
      toast({ title: "Payment successful!", variant: "success" });
      router.push(`/checkout/success?redirect=${encodeURIComponent(redirect)}`);
    } catch (err) {
      // Re-fetch plan state in case it was deactivated or its price was changed.
      fetchLivePlanById(plan.id, country)
        .then((latest) => setPlan(latest))
        .catch(() => {});
      toast({ title: "Payment failed", description: err instanceof Error ? err.message : undefined, variant: "error" });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="mb-8 text-center">
        <Logo size={36} className="justify-center" />
        <h1 className="font-display text-h2 mt-4">Complete Your Purchase</h1>
        <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
          You&apos;re subscribing to the <b>{plan.name}</b> plan.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* Payment Form */}
        <div className="card">
          <h2 className="font-display text-h3 mb-4">Payment Details</h2>

          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold" htmlFor="card-name">Name on card</label>
              <input id="card-name" className="field" defaultValue={`${user.firstName} ${user.lastName}`} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-semibold" htmlFor="card-number">Card number</label>
              <div className="relative">
                <input id="card-number" className="field pr-12" placeholder="4242 4242 4242 4242" inputMode="numeric" />
                <Icon name="credit-card" className="absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2" style={{ color: "var(--faint)" }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold" htmlFor="expiry">Expiry</label>
                <input id="expiry" className="field" placeholder="MM / YY" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold" htmlFor="cvc">CVC</label>
                <input id="cvc" className="field" placeholder="123" inputMode="numeric" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onPay}
            disabled={processing}
            className="btn btn-primary btn-lg mt-6 w-full"
          >
            {processing ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Processing...
              </>
            ) : (
              <>Pay {formatMoney(total, country)}</>
            )}
          </button>

          <div className="mt-4 flex items-center justify-center gap-4 text-xs" style={{ color: "var(--muted)" }}>
            <span className="flex items-center gap-1"><Icon name="shield" className="h-3 w-3" /> Secure Payment</span>
            <span className="flex items-center gap-1"><Icon name="lock" className="h-3 w-3" /> SSL Encrypted</span>
          </div>
        </div>

        {/* Order Summary */}
        <div className="card h-fit">
          <h3 className="font-display text-sm font-semibold mb-4">Order Summary</h3>

          <div className="rounded-xl p-4" style={{ background: "var(--primary-soft)" }}>
            <p className="font-display text-base font-semibold">{plan.name}</p>
            <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>{plan.durationDays} days access</p>
          </div>

          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span style={{ color: "var(--muted)" }}>Plan price</span>
              <span className="font-medium">{formatMoney(plan.price, country)}</span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--muted)" }}>{countryCfg.taxLabel}</span>
              <span className="font-medium">{formatMoney(tax, country)}</span>
            </div>
            {plan.originalPrice && (
              <div className="flex justify-between" style={{ color: "var(--success)" }}>
                <span>Savings</span>
                <span className="font-semibold">-{formatMoney(plan.originalPrice - plan.price, country)}</span>
              </div>
            )}
            <hr className="divider" />
            <div className="flex justify-between text-base font-bold">
              <span>Total</span>
              <span>{formatMoney(total, country)}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2 text-xs" style={{ color: "var(--muted)" }}>
            <p className="flex items-center gap-1.5"><Icon name="check" className="h-3 w-3" style={{ color: "var(--success)" }} /> Instant activation</p>
            <p className="flex items-center gap-1.5"><Icon name="check" className="h-3 w-3" style={{ color: "var(--success)" }} /> Unlock all providers</p>
            <p className="flex items-center gap-1.5"><Icon name="check" className="h-3 w-3" style={{ color: "var(--success)" }} /> 7-day money-back guarantee</p>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs" style={{ color: "var(--faint)" }}>
        This is a demo checkout. No real payment will be processed.
      </p>
    </section>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutContent />
    </Suspense>
  );
}
