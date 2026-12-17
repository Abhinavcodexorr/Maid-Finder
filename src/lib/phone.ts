import { getCountryConfig } from "@/lib/countries";

/** Digits-only international form for tel:/wa.me links; bare national numbers get the country dial code. */
export function intlPhone(phone: string, country?: string | null): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return digits;
  const { dialCode, mobileLength } = getCountryConfig(country);
  const dialDigits = dialCode.replace("+", "");
  if (digits.startsWith(dialDigits) && digits.length > mobileLength) return digits;
  if (digits.length === 10 && /^[6-9]/.test(digits) && (!country || country === "IN")) return `91${digits}`;
  return `${dialDigits}${digits.replace(/^0+/, "")}`;
}
