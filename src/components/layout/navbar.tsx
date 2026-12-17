"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { useLocation } from "@/context/LocationContext";
import { COUNTRIES, COUNTRY_LIST, type CountryCode } from "@/lib/countries";
import { Icon } from "@/components/ui/icon";
import { Logo } from "@/components/ui/logo";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { ServicesMenu } from "@/components/layout/services-menu";
import { ProfessionalsMenu } from "@/components/layout/professionals-menu";
import { ResourcesMenu, RESOURCE_GUIDES, RESOURCE_LEARN_MORE } from "@/components/layout/resources-menu";

const NAV_LINKS = [
  { label: "Services", href: "/services" },
  { label: "Find Professionals", href: "/providers" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Membership", href: "/membership" },
  { label: "Resources", href: "/blog" },
  { label: "Contact", href: "/contact" },
];

const AUTH_NAV_LINKS = [
  { label: "Services", href: "/services" },
  { label: "Find Professionals", href: "/providers" },
  { label: "Saved", href: "/dashboard/saved" },
  { label: "Resources", href: "/blog" },
  { label: "Contact", href: "/contact" },
];

const PROFILE_LINKS = [
  { label: "My Dashboard", href: "/dashboard", icon: "grid" },
  { label: "My Profile", href: "/dashboard/profile", icon: "user" },
  { label: "Saved Professionals", href: "/dashboard/saved", icon: "heart" },
  { label: "Membership", href: "/dashboard/membership", icon: "award" },
  { label: "Settings", href: "/dashboard/settings", icon: "settings" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isSubscribed, logout } = useAuth();
  const { country, setCountry } = useLocation();
  const activeCountry = COUNTRIES[country];
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [countryMenuPath, setCountryMenuPath] = useState<string | null>(null);
  const [mobilePath, setMobilePath] = useState<string | null>(null);
  const menuOpen = menuPath === pathname;
  const countryMenuOpen = countryMenuPath === pathname;
  const mobileOpen = mobilePath === pathname;
  const setMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === "function" ? next(menuOpen) : next;
    setMenuPath(val ? pathname : null);
  };
  const setCountryMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === "function" ? next(countryMenuOpen) : next;
    setCountryMenuPath(val ? pathname : null);
  };
  const setMobileOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === "function" ? next(mobileOpen) : next;
    setMobilePath(val ? pathname : null);
  };
  const menuRef = useRef<HTMLDivElement>(null);
  const countryMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuPath(null);
      if (countryMenuRef.current && !countryMenuRef.current.contains(e.target as Node)) setCountryMenuPath(null);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  const onLogout = () => {
    logout();
    setMenuOpen(false);
    router.push("/");
  };

  const navLinks = user ? AUTH_NAV_LINKS : NAV_LINKS;

  return (
    <>
      <AnnouncementBar />
      <header
        className="sticky top-0 z-50 border-b bg-white/95 shadow-[0_1px_0_rgba(15,23,42,0.03)] backdrop-blur-xl"
        style={{ borderColor: "var(--line)" }}
      >
        <nav className="container-page flex h-[72px] items-center justify-between gap-4">
          {/* Logo */}
          <Link href="/" className="shrink-0">
            <Logo size={36} wordmarkClassName="text-xl" />
          </Link>

          {/* Desktop Nav Links */}
          <div className="hidden flex-1 items-center justify-center gap-1 xl:flex">
            {navLinks.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + "/");
              if (item.href === "/services") return <ServicesMenu key={item.href} active={active} />;
              if (item.href === "/providers") return <ProfessionalsMenu key={item.href} active={active} />;
              if (item.label === "Resources") {
                // Pages that already have their own nav item (How It Works, Membership, Contact) must not also light up Resources.
                const ownNavPaths = NAV_LINKS.filter((l) => l.label !== "Resources").map((l) => l.href);
                const resourceActive = [...RESOURCE_GUIDES, ...RESOURCE_LEARN_MORE].some((r) => {
                  const path = r.href.split("#")[0];
                  return !ownNavPaths.includes(path) && (pathname === path || pathname.startsWith(path + "/"));
                });
                return <ResourcesMenu key={item.label} active={resourceActive} />;
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="relative whitespace-nowrap rounded-lg px-2 py-2 text-[15px] font-semibold transition-colors hover:text-[var(--primary)] xl:px-3.5"
                  style={{
                    color: active ? "var(--primary)" : "var(--ink)",
                  }}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="nav-indicator"
                      className="absolute inset-x-3 -bottom-[21px] h-0.5 rounded-full"
                      style={{ background: "var(--primary)" }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Right Section */}
          <div className="flex items-center gap-2">
            {/* Country switcher */}
            <div className="relative" ref={countryMenuRef}>
              <button
                type="button"
                onClick={() => setCountryMenuOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={countryMenuOpen}
                aria-label={`Country: ${activeCountry.name}`}
                className="flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--line-light)] sm:text-[13px]"
                style={{ borderColor: "var(--line)", color: "var(--ink)" }}
              >
                <span className="text-base leading-none">{activeCountry.flag}</span>
                <span className="hidden sm:inline">{activeCountry.name}</span>
                <Icon
                  name="chevron-down"
                  className="h-3.5 w-3.5 transition-transform"
                  style={{
                    color: "var(--muted)",
                    transform: countryMenuOpen ? "rotate(180deg)" : "rotate(0deg)",
                  }}
                />
              </button>
              <AnimatePresence>
                {countryMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    role="listbox"
                    className="absolute right-0 mt-2 w-48 overflow-hidden rounded-2xl border bg-white p-1.5 shadow-xl"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <p className="px-3 pb-1 pt-1.5 text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--muted)" }}>
                      Select country
                    </p>
                    {COUNTRY_LIST.map((c) => {
                      const on = c.code === country;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          role="option"
                          aria-selected={on}
                          onClick={() => {
                            setCountry(c.code as CountryCode);
                            setCountryMenuOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-[var(--line-light)]"
                          style={{
                            background: on ? "var(--primary-soft)" : undefined,
                            color: on ? "var(--primary-dark)" : "var(--ink)",
                          }}
                        >
                          <span className="text-base leading-none">{c.flag}</span>
                          <span className="flex-1">{c.name}</span>
                          {on && <Icon name="check" className="h-3.5 w-3.5" style={{ color: "var(--primary)" }} />}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Subscription badge */}
            {isSubscribed && (
              <span className="pill pill-success hidden sm:inline-flex">
                <Icon name="check" className="h-3 w-3" /> Active
              </span>
            )}

            {user ? (
              <>
                {/* Notifications bell */}
                <button
                  type="button"
                  className="relative hidden rounded-lg p-2 transition-colors hover:bg-[var(--line-light)] xl:block"
                  aria-label="Notifications"
                >
                  <Icon name="bell" className="h-5 w-5" style={{ color: "var(--muted)" }} />
                </button>

                {/* Profile dropdown */}
                <div className="relative hidden xl:block" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="flex items-center gap-2 rounded-lg py-1.5 pl-1.5 pr-2 transition-colors hover:bg-[var(--line-light)]"
                    aria-label="Profile menu"
                  >
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
                      style={{ background: "var(--gradient-primary)" }}
                    >
                      {user.firstName[0]}{user.lastName[0]}
                    </span>
                    <Icon
                      name="chevron-down"
                      className="h-3.5 w-3.5 transition-transform"
                      style={{
                        color: "var(--muted)",
                        transform: menuOpen ? "rotate(180deg)" : "rotate(0deg)",
                      }}
                    />
                  </button>

                  <AnimatePresence>
                    {menuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border bg-white shadow-lg"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <div className="border-b px-4 py-3" style={{ borderColor: "var(--line)" }}>
                          <p className="truncate text-sm font-semibold">{user.firstName} {user.lastName}</p>
                          <p className="truncate text-xs" style={{ color: "var(--muted)" }}>{user.email}</p>
                        </div>
                        {PROFILE_LINKS.map((link) => (
                          <Link
                            key={link.href}
                            href={link.href}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-[var(--line-light)]"
                          >
                            <Icon name={link.icon} className="h-4 w-4" style={{ color: "var(--muted)" }} />
                            {link.label}
                          </Link>
                        ))}
                        <div className="border-t" style={{ borderColor: "var(--line)" }}>
                          <button
                            type="button"
                            onClick={onLogout}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-[var(--error-soft)]"
                            style={{ color: "var(--error)" }}
                          >
                            <Icon name="log-out" className="h-4 w-4" />
                            Log out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </>
            ) : (
              <div className="hidden items-center gap-3 xl:flex">
                <Link href="/providers" aria-label="Search professionals" className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[var(--line-light)]">
                  <Icon name="search" className="h-[18px] w-[18px]" style={{ color: "var(--ink)" }} />
                </Link>
                <Link href="/login" className="px-2 text-[15px] font-semibold transition-colors hover:text-[var(--primary)]" style={{ color: "var(--ink)" }}>
                  Log in
                </Link>
                <Link href="/signup" className="btn btn-primary !rounded-full !px-6 shadow-md">
                  Register free
                </Link>
              </div>
            )}

            {/* Mobile hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 transition-colors hover:bg-[var(--line-light)] xl:hidden"
              aria-label="Open menu"
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/40 xl:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ ease: [0.22, 1, 0.36, 1], duration: 0.3 }}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-0 flex h-full w-[300px] max-w-[85vw] flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "var(--line)" }}>
                <Logo size={28} wordmarkClassName="text-base" />
                <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <Icon name="x" className="h-5 w-5" style={{ color: "var(--muted)" }} />
                </button>
              </div>

              {user && (
                <div className="border-b px-5 py-4" style={{ borderColor: "var(--line)", background: "var(--line-light)" }}>
                  <p className="text-sm font-semibold">{user.firstName} {user.lastName}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>{user.email}</p>
                  {isSubscribed && (
                    <span className="pill pill-success mt-2">
                      <Icon name="check" className="h-3 w-3" /> Membership Active
                    </span>
                  )}
                </div>
              )}

              <nav className="flex-1 overflow-y-auto py-2">
                {navLinks.map((item) => {
                  const active = pathname === item.href;
                  if (item.label === "Resources") {
                    return (
                      <div key={item.label}>
                        <p className="px-5 pb-1 pt-4 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--muted)" }}>Resources</p>
                        {[...RESOURCE_GUIDES.map((r) => ({ label: r.label, href: r.href })), ...RESOURCE_LEARN_MORE].map((r) => (
                          <Link key={r.href} href={r.href} className="flex items-center px-5 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--line-light)]" style={{ color: "var(--ink)" }}>
                            {r.label}
                          </Link>
                        ))}
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="flex items-center px-5 py-3 text-sm font-medium transition-colors"
                      style={{
                        color: active ? "var(--primary)" : "var(--ink)",
                        background: active ? "var(--primary-soft)" : "transparent",
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}

                {user && (
                  <>
                    <hr className="my-2" style={{ borderColor: "var(--line)" }} />
                    {PROFILE_LINKS.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-[var(--line-light)]"
                      >
                        <Icon name={link.icon} className="h-4 w-4" style={{ color: "var(--muted)" }} />
                        {link.label}
                      </Link>
                    ))}
                  </>
                )}
              </nav>

              <div className="border-b px-5 py-3" style={{ borderColor: "var(--line)" }}>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: "var(--muted)" }}>Country</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {COUNTRY_LIST.map((c) => {
                    const on = c.code === country;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => setCountry(c.code as CountryCode)}
                        className="flex items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-semibold transition-colors"
                        style={{
                          borderColor: on ? "var(--primary)" : "var(--line)",
                          background: on ? "var(--primary-soft)" : "white",
                          color: on ? "var(--primary-dark)" : "var(--ink)",
                        }}
                      >
                        <span>{c.flag}</span>
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t p-4" style={{ borderColor: "var(--line)" }}>
                {user ? (
                  <button type="button" onClick={onLogout} className="btn btn-outline w-full" style={{ color: "var(--error)", borderColor: "var(--error)" }}>
                    <Icon name="log-out" className="h-4 w-4" /> Log out
                  </button>
                ) : (
                  <div className="grid gap-2">
                    <Link href="/signup" className="btn btn-primary w-full">Register free</Link>
                    <Link href="/login" className="btn btn-outline w-full">Log in</Link>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
