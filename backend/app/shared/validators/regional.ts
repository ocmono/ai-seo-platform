import { canonicalTimezone, isCountry, isCurrency, type RegionalPreferences } from "@contracts/regional";
import { field, InputError } from "./input";

export function regionalPreferences(form: FormData, required = true): RegionalPreferences {
  const country = field(form, "country").trim().toUpperCase();
  const currency = field(form, "currency").trim().toUpperCase();
  const timezone = field(form, "timezone").trim();
  const canonical = canonicalTimezone(timezone);
  if ((required || country) && !isCountry(country)) throw new InputError("Choose a supported country.");
  if ((required || currency) && !isCurrency(currency)) throw new InputError("Choose a supported currency.");
  if ((required || timezone) && !canonical) throw new InputError("Choose a supported time zone.");
  return { country: country || null, currency: currency || null, timezone: canonical };
}
