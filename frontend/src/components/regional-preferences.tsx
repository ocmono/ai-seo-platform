"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { countries, getEmojiFlag, type TCurrencyCode } from "countries-list";
import { currencies } from "countries-list/currencies";
import { canonicalTimezone, currencyCodes, emptyRegion, isCountry, regionalDefaults, supportedTimezones, timezoneCountries, type RegionalPreferences } from "@contracts/regional";

type Option = { code: string; label: string };
const displayCountry = new Intl.DisplayNames(["en"], { type: "region" });
const displayCurrency = new Intl.DisplayNames(["en"], { type: "currency" });

export const countryOptions = Object.keys(countries).filter(isCountry).map((code) => ({
  code, label: `${getEmojiFlag(code)} ${countries[code].name}`,
})).sort((a, b) => countries[a.code].name.localeCompare(countries[b.code].name, "en"));

export const currencyOptions = currencyCodes.map((code) => {
  const currency = currencies[code as TCurrencyCode];
  const name = currency?.name ?? displayCurrency.of(code);
  const symbol = currency?.symbol;
  return { code, label: `${code} — ${name}${symbol && symbol !== code ? ` (${symbol})` : ""}` };
});

export const timezoneOptions = supportedTimezones().flatMap((code) => {
  try {
    const offset = new Intl.DateTimeFormat("en", { timeZone: code, timeZoneName: "longOffset" })
      .formatToParts().find(({ type }) => type === "timeZoneName")?.value.replace("GMT", "UTC") ?? "UTC";
    const city = code.split("/").at(-1)?.replaceAll("_", " ");
    const regions = timezoneCountries(code).filter(isCountry).map((country) => displayCountry.of(country));
    return [{ code, label: `(${offset}) ${city}${regions.length ? " — " + regions.join(", ") : ""}` }];
  } catch {
    return [];
  }
}).sort((a, b) => a.code.localeCompare(b.code));

function browserDefaults() {
  const zone = canonicalTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? "UTC";
  const region = navigator.languages.map((locale) => {
    try { return new Intl.Locale(locale).region; }
    catch { return undefined; }
  }).find((code) => code && isCountry(code)) ?? timezoneCountries(zone).find(isCountry);
  return region ? JSON.stringify(regionalDefaults(region, zone)) : JSON.stringify({ ...emptyRegion, timezone: zone });
}

const subscribe = () => () => {};

type FieldProps = {
  name: string;
  title: string;
  options: Option[];
  selected: string | null;
  required: boolean;
  onSelect: (code: string | null) => void;
  hint?: string;
};

function DropdownField({ name, title, options, selected, required, onSelect, hint }: FieldProps) {
  const hintId = useId();
  return <label>{title}
    <select name={name} value={selected ?? ""} required={required}
      aria-describedby={hint ? hintId : undefined}
      onChange={(event) => onSelect(event.currentTarget.value || null)}>
      <option value="" disabled={required}>{required ? "Select " + title.toLowerCase() : "Inherit organization setting"}</option>
      {options.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
    </select>
    {hint && <small id={hintId} className="auth-hint">{hint}</small>}
  </label>;
}

function SearchableField({ name, title, options, selected, required, onSelect, hint }: FieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ base: string | null; text: string }>();
  const text = draft?.base === selected ? draft?.text : undefined;
  const selection = options.find(({ code }) => code === selected);

  useEffect(() => {
    inputRef.current?.setCustomValidity(text ? "Choose an option from the list." : "");
  }, [text]);

  return <label htmlFor={id}>{title}
    <input ref={inputRef} id={id} list={id + "-choices"} autoComplete="off" required={required}
      aria-describedby={hint ? id + "-hint" : undefined}
      placeholder={required ? "Search " + title.toLowerCase() : "Inherit organization setting"}
      value={text ?? selection?.label ?? ""} onChange={(event) => {
        const input = event.currentTarget;
        const value = input.value;
        const option = options.find(({ label }) => label === value);
        if (option || !value) {
          input.setCustomValidity("");
          setDraft(undefined);
          onSelect(option?.code ?? null);
        } else {
          input.setCustomValidity("Choose an option from the list.");
          setDraft({ base: selected, text: value });
        }
      }} />
    <input type="hidden" name={name} value={selected ?? ""} />
    <datalist id={id + "-choices"}>{options.map(({ code, label }) => <option key={code} value={label} label={code} />)}</datalist>
    {hint && <small id={id + "-hint"} className="auth-hint">{hint}</small>}
  </label>;
}

export function RegionalFields({ initial, suggest = false, required = true }: {
  initial?: RegionalPreferences; suggest?: boolean; required?: boolean;
}) {
  const browser = useSyncExternalStore(subscribe, browserDefaults, () => "");
  const [edited, setEdited] = useState<RegionalPreferences>();
  if (!browser) return <fieldset className="regional-fields" aria-busy="true" disabled>
    <legend>Regional preferences</legend><p>Loading regional options…</p>
  </fieldset>;
  const preferences = edited ?? initial ?? (suggest && browser ? JSON.parse(browser) as RegionalPreferences : emptyRegion);

  return <fieldset className="stack-form regional-fields">
    <legend>Regional preferences</legend>
    <DropdownField name="country" title="Country" options={countryOptions}
      selected={preferences.country} required={required} onSelect={(country) => setEdited(
        required && country ? regionalDefaults(country) : { ...preferences, country }
      )} />
    <DropdownField name="currency" title="Default currency" options={currencyOptions}
      selected={preferences.currency} required={required} onSelect={(currency) => setEdited({ ...preferences, currency })}
      hint={required ? "Used as the default for budgets and financial reporting." : undefined} />
    <SearchableField key={"timezone:" + preferences.country} name="timezone" title="Time zone" options={timezoneOptions}
      selected={preferences.timezone ? canonicalTimezone(preferences.timezone) : null} required={required}
      onSelect={(timezone) => setEdited({ ...preferences, timezone })}
      hint={required ? "Used as the default for scheduling and reports." : undefined} />
  </fieldset>;
}
