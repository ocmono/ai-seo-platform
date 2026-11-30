import { countries } from "countries-list";
import { currencies } from "countries-list/currencies";
import { getAllTimezones, getTimezone, getTimezonesForCountry } from "countries-and-timezones";
import currencyData from "./currency-codes.json";

export type RegionalPreferences = { country: string | null; currency: string | null; timezone: string | null };
export const emptyRegion: RegionalPreferences = { country: null, currency: null, timezone: null };
// Retain previously accepted codes for organizations with existing settings.
export const currencyCodes: readonly string[] = [...new Set([...Object.keys(currencies), ...currencyData])].sort();

export function isCountry(code: string): code is keyof typeof countries {
  return code !== "XK" && Object.hasOwn(countries, code);
}

export function isCurrency(code: string) {
  return currencyCodes.includes(code);
}

export function canonicalTimezone(name: string): string | null {
  if (["UTC", "Etc/UTC", "Etc/GMT", "GMT"].includes(name)) return "UTC";
  const zone = getTimezone(name);
  const canonical = zone?.aliasOf ?? zone?.name;
  if (canonical) return canonical;
  return Intl.supportedValuesOf("timeZone").includes(name) ? name : null;
}

const preferredZones: Record<string, string> = {
  IN: "Asia/Kolkata", US: "America/New_York", GB: "Europe/London", AE: "Asia/Dubai", SG: "Asia/Singapore",
  AU: "Australia/Sydney", DE: "Europe/Berlin", CA: "America/Toronto", BR: "America/Sao_Paulo",
};

export function regionalDefaults(country: string, browserZone?: string): RegionalPreferences {
  if (!isCountry(country)) return emptyRegion;
  const zones = getTimezonesForCountry(country) ?? [];
  const detected = browserZone && canonicalTimezone(browserZone);
  const timezone = (detected && zones.some((zone) => zone.name === detected) ? detected : preferredZones[country])
    ?? zones[0]?.name ?? "UTC";
  return { country, currency: countries[country].currency.find(isCurrency) ?? null, timezone };
}

export function timezoneCountries(name: string) {
  return getTimezone(name)?.countries ?? [];
}

export function supportedTimezones() {
  return [...new Set(["UTC", ...[...Object.keys(getAllTimezones()), ...Intl.supportedValuesOf("timeZone")]
    .map(canonicalTimezone).filter((value) => value !== null)])];
}

export function effectiveRegion(overrides: RegionalPreferences, organization: RegionalPreferences): RegionalPreferences {
  return {
    country: overrides.country ?? organization.country,
    currency: overrides.currency ?? organization.currency,
    timezone: overrides.timezone ?? organization.timezone,
  };
}
