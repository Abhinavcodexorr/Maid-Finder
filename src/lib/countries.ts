/**
 * Everything that differs by country across the website: currency, phone format, region lists and
 * government IDs. The codes match the backend's countries (IN, AU, AE).
 *
 * To change which IDs a country accepts, edit its `ids` list — the registration screen is built from it.
 */
export type CountryCode = "IN" | "AU" | "AE";

export interface IdDocument {
  /** Stable key, also sent to the backend as part of `idType` (e.g. "passport_front"). */
  key: string;
  label: string;
  /** One upload tile per side, in order. */
  sides: string[];
  /** India's Aadhaar and PAN already have dedicated backend fields (and admin-panel previews). */
  legacy?: "aadhaar" | "pan";
}

export interface CountryConfig {
  code: CountryCode;
  name: string;
  flag: string;
  dialCode: string;
  currencyCode: string;
  currencySymbol: string;
  locale: string;
  taxLabel: string;
  taxRate: number;
  examplePlace: string;
  /** National mobile number as typed, without the dial code. */
  mobilePattern: RegExp;
  mobileLength: number;
  mobilePlaceholder: string;
  regionLabel: string;
  postalLabel: string;
  /** Fixed digit length for postal/pin codes, or null when optional/free-form (e.g. UAE). */
  postalLength: number | null;
  /** India's states and cities come from the geo API; other countries use this fixed list and a typed city. */
  states: string[] | null;
  ids: IdDocument[];
}

export const COUNTRIES: Record<CountryCode, CountryConfig> = {
  IN: {
    code: "IN",
    name: "India",
    flag: "🇮🇳",
    dialCode: "+91",
    currencyCode: "INR",
    currencySymbol: "₹",
    locale: "en-IN",
    taxLabel: "GST (18%)",
    taxRate: 0.18,
    examplePlace: "Mumbai, Delhi, Bengaluru",
    mobilePattern: /^[6-9]\d{9}$/,
    mobileLength: 10,
    mobilePlaceholder: "98765 XXXXX",
    regionLabel: "State",
    postalLabel: "Pincode",
    postalLength: 6,
    states: null,
    ids: [
      { key: "aadhaar", label: "Aadhaar Card", sides: ["Front", "Back"], legacy: "aadhaar" },
      { key: "pan", label: "PAN Card", sides: ["Front"], legacy: "pan" },
      { key: "passport", label: "Passport", sides: ["Front", "Back"] },
      { key: "driving_licence", label: "Driving Licence", sides: ["Front", "Back"] },
      { key: "voter_id", label: "Voter ID", sides: ["Front", "Back"] },
    ],
  },
  AU: {
    code: "AU",
    name: "Australia",
    flag: "🇦🇺",
    dialCode: "+61",
    currencyCode: "AUD",
    currencySymbol: "$",
    locale: "en-AU",
    taxLabel: "GST (10%)",
    taxRate: 0.1,
    examplePlace: "Sydney, Melbourne, Brisbane",
    mobilePattern: /^4\d{8}$/,
    mobileLength: 9,
    mobilePlaceholder: "4XX XXX XXX",
    regionLabel: "State / Territory",
    postalLabel: "Postcode",
    postalLength: 4,
    states: [
      "Australian Capital Territory",
      "New South Wales",
      "Northern Territory",
      "Queensland",
      "South Australia",
      "Tasmania",
      "Victoria",
      "Western Australia",
    ],
    ids: [
      { key: "driver_licence", label: "Driver Licence", sides: ["Front", "Back"] },
      { key: "passport", label: "Passport", sides: ["Photo page"] },
      { key: "photo_card", label: "Photo Card", sides: ["Front", "Back"] },
    ],
  },
  AE: {
    code: "AE",
    name: "UAE",
    flag: "🇦🇪",
    dialCode: "+971",
    currencyCode: "AED",
    currencySymbol: "AED",
    locale: "en-AE",
    taxLabel: "VAT (5%)",
    taxRate: 0.05,
    examplePlace: "Dubai, Abu Dhabi, Sharjah",
    mobilePattern: /^5\d{8}$/,
    mobileLength: 9,
    mobilePlaceholder: "50 XXX XXXX",
    regionLabel: "Emirate",
    postalLabel: "PO Box (optional)",
    postalLength: null,
    states: [
      "Abu Dhabi",
      "Ajman",
      "Dubai",
      "Fujairah",
      "Ras Al Khaimah",
      "Sharjah",
      "Umm Al Quwain",
    ],
    ids: [
      { key: "emirates_id", label: "Emirates ID", sides: ["Front", "Back"] },
      { key: "passport", label: "Passport", sides: ["Photo page"] },
      { key: "residence_visa", label: "UAE Residence Visa", sides: ["Front"] },
      { key: "driving_licence", label: "UAE Driving Licence", sides: ["Front", "Back"] },
    ],
  },
};

export const COUNTRY_LIST: CountryConfig[] = [COUNTRIES.IN, COUNTRIES.AU, COUNTRIES.AE];
export const DEFAULT_COUNTRY: CountryCode = "IN";

export function isCountryCode(value: unknown): value is CountryCode {
  return value === "IN" || value === "AU" || value === "AE";
}

export function getCountryConfig(code?: string | null): CountryConfig {
  const upper = typeof code === "string" ? code.trim().toUpperCase() : "";
  return isCountryCode(upper) ? COUNTRIES[upper] : COUNTRIES[DEFAULT_COUNTRY];
}

export function formatMoney(amount: number, country?: string | null): string {
  const cfg = getCountryConfig(country);
  try {
    return new Intl.NumberFormat(cfg.locale, { style: "currency", currency: cfg.currencyCode, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${cfg.currencySymbol} ${amount.toLocaleString()}`;
  }
}

export function maskedPrice(country?: string | null): string {
  const cfg = getCountryConfig(country);
  return `${cfg.currencySymbol} ${"•".repeat(2)},${"•".repeat(3)}`;
}

export function maskedPhone(country?: string | null): string {
  const cfg = getCountryConfig(country);
  return `${cfg.dialCode} ${"X".repeat(cfg.mobileLength)}`;
}

/**
 * Cleans what someone typed or pasted into the national mobile number: digits only, and without the
 * trunk "0" Australians/UAE residents write first (0412 345 678 / 050 123 4567) or a pasted country prefix.
 */
export function normalizeMobile(code: CountryCode, raw: string): string {
  const { dialCode, mobileLength } = COUNTRIES[code];
  let digits = raw.replace(/\D/g, "");
  const prefix = dialCode.replace("+", "");
  if (digits.startsWith(prefix) && digits.length > mobileLength) digits = digits.slice(prefix.length);
  if ((code === "AU" || code === "AE") && digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, mobileLength);
}
