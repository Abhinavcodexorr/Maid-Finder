"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icon";
import { HoverMenu, MenuHeading, MenuItem } from "@/components/layout/hover-menu";
import { useLocation } from "@/context/LocationContext";
import { COUNTRIES } from "@/lib/countries";
import type { CatalogService } from "@/lib/services";
import { fetchCatalogServices, fetchLiveProviders, getCategoryById } from "@/lib/services";
import { getFeaturedProvidersFrom } from "@/lib/services/providers";
import { colorForCategory } from "@/lib/category-colors";
import type { AvailabilityType, Provider } from "@/types/marketplace";
import { Shimmer } from "@/components/ui/shimmer";
import { ServiceGlyph, serviceImage } from "@/components/ui/service-glyph";

const MENU_PROFESSIONALS = 3;

const MENU_SPECIALISTS = 8;

const SCHEDULE_NOTE: Record<Exclude<AvailabilityType, "live-in">, string> = {
  "full-time": "Full-day work (8–10 hrs)",
  "part-time": "A few hours daily (2–4 hrs)",
  hourly: "Hourly slots billed per hour",
  "one-time": "Hours that suit you",
};

const ALL_SCHEDULES: Array<{ id: Exclude<AvailabilityType, "live-in">; label: string; note: string }> = [
  { id: "part-time", label: "Part-time (2–4h)", note: SCHEDULE_NOTE["part-time"] },
  { id: "hourly", label: "Hourly", note: SCHEDULE_NOTE.hourly },
  { id: "full-time", label: "Full-day", note: SCHEDULE_NOTE["full-time"] },
  { id: "one-time", label: "Flexible", note: SCHEDULE_NOTE["one-time"] },
];

/** "Find Professionals" nav item: opens only the types, services, and profiles that actually exist in the active country. */
export function ProfessionalsMenu({ active }: { active: boolean }) {
  const { country } = useLocation();
  const countryCfg = COUNTRIES[country];
  const [loaded, setLoaded] = useState<{ country: string; all: Provider[]; services: CatalogService[] } | null>(null);
  const loadingCountryRef = useRef<string | null>(null);

  const loadFor = (targetCountry = country) => {
    if (loadingCountryRef.current === targetCountry) return;
    loadingCountryRef.current = targetCountry;
    Promise.all([
      fetchCatalogServices(targetCountry, { onlyWithProviders: true }).catch(() => [] as CatalogService[]),
      fetchLiveProviders(targetCountry).catch(() => [] as Provider[]),
    ]).then(([services, all]) => {
      if (loadingCountryRef.current === targetCountry) {
        setLoaded({ country: targetCountry, all, services });
      }
    });
  };

  // Reload when the visitor's active country changes so the hover menu matches that country.
  useEffect(() => {
    loadFor(country);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  const load = () => loadFor(country);

  const isLoading = loaded?.country !== country;
  const all = isLoading ? null : loaded.all;
  const services = isLoading ? null : loaded.services;

  // Only keep services, schedule types, and stay modes that have at least one approved provider in this country.
  const activeServices =
    services && all
      ? services.filter((svc) =>
          all.some((p) => (p.categoryIds?.length ? p.categoryIds : [p.categoryId]).includes(svc.key))
        )
      : [];
  const serviceNames = Object.fromEntries(activeServices.map((svc) => [svc.key, svc.name]));
  const providers = all === null ? null : getFeaturedProvidersFrom(all, MENU_PROFESSIONALS);
  const specialists = activeServices.slice(0, MENU_SPECIALISTS);
  const availableSchedules = all
    ? ALL_SCHEDULES.filter((x) =>
        all.some((p) => p.availabilityType === x.id || (x.id === "hourly" && p.priceUnit === "per hour"))
      )
    : [];
  const hasLiveIn = Boolean(all?.some((p) => (p.stay ?? []).includes("live-in")));
  const hasLiveOut = Boolean(all?.some((p) => (p.stay ?? []).includes("live-out")));

  return (
    <HoverMenu label="Find Professionals" href="/providers" active={active} onOpen={load}>
      {(close) => (
        <div className="grid gap-10 md:grid-cols-[0.8fr_1.4fr_340px]">
          <div>
            <MenuHeading>By type</MenuHeading>
            {isLoading ? (
              <div className="mt-2 space-y-2.5" aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Shimmer key={i} className="h-10 rounded-2xl" />
                ))}
              </div>
            ) : (all?.length ?? 0) === 0 ? (
              <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
                No professionals registered in {countryCfg.name} yet.
              </p>
            ) : (
              <>
                <MenuItem href="/providers" title="All professionals" note="Browse every verified profile" onClick={close} />
                {availableSchedules.map((x) => (
                  <MenuItem key={x.id} href={`/providers?availability=${x.id}`} title={x.label} note={x.note} onClick={close} />
                ))}
                {hasLiveIn && <MenuItem href="/providers?stay=live-in" title="Live-in" note="Stays at your home" onClick={close} />}
                {hasLiveOut && <MenuItem href="/providers?stay=live-out" title="Live-out" note="Comes in each day" onClick={close} />}
              </>
            )}
          </div>

          <div>
            <MenuHeading>Specialists</MenuHeading>
            {isLoading && (
              <div className="space-y-3" aria-busy="true">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Shimmer key={i} className="h-12 rounded-2xl" />
                ))}
              </div>
            )}
            {!isLoading && specialists.length === 0 && (
              <p className="mt-2 text-sm" style={{ color: "var(--muted)" }}>
                No specialists available in {countryCfg.name} yet.
              </p>
            )}
            <div className="grid grid-cols-2 gap-x-6">
              {specialists.map((svc) => (
                <Link key={svc.key} href={`/providers?category=${svc.key}`} role="menuitem" onClick={close} className="group flex items-center gap-3 py-2.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--line-light)]">
                    {serviceImage(svc) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={serviceImage(svc)!} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <ServiceGlyph name={svc.name} className="h-4 w-4 text-[var(--primary)]" />
                    )}
                  </span>
                  <span className="text-[16px] font-semibold leading-snug transition-colors group-hover:text-[var(--primary)]" style={{ color: "var(--ink)" }}>{svc.name}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-3xl p-6" style={{ background: "var(--surface-muted)" }}>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: "var(--primary)" }}>New profiles</p>
            {providers === null && (
              <div className="mt-4 space-y-3" aria-busy="true">
                {Array.from({ length: MENU_PROFESSIONALS }).map((_, i) => (
                  <Shimmer key={i} className="h-12 rounded-2xl" />
                ))}
              </div>
            )}
            {providers !== null && providers.length === 0 && (
              <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
                No professionals listed in {countryCfg.name} yet.
              </p>
            )}
            <div className="mt-3 space-y-1">
              {(providers ?? []).map((p) => {
                const color = colorForCategory(p.categoryId);
                return (
                  <Link key={p.id} href={`/providers/${p.id}`} role="menuitem" onClick={close} className="flex items-center gap-3 rounded-2xl py-2 transition-colors hover:text-[var(--primary)]">
                    <Avatar
                      initials={`${p.firstName[0]}${p.lastName[0] ?? ""}`}
                      imageUrl={p.photo}
                      color={color.color}
                      soft={color.soft}
                      rounded="rounded-full"
                      ring={false}
                      className="h-11 w-11 text-xs"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{p.firstName} {p.lastName ? `${p.lastName[0]}.` : ""}</span>
                      <span className="block truncate text-xs" style={{ color: "var(--muted)" }}>
                        {serviceNames[p.categoryId] ?? getCategoryById(p.categoryId)?.name ?? "Professional"} · {p.city || p.area}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
            {(providers?.length ?? 0) > 0 && (
              <Link href="/providers" onClick={close} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold" style={{ color: "var(--primary)" }}>
                Browse all professionals <Icon name="arrow-right" className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      )}
    </HoverMenu>
  );
}
