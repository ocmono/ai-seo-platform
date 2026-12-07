export class InputError extends Error {}

export function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export function text(form: FormData, name: string, label: string, max = 120, required = true) {
  const value = field(form, name).trim();
  if ((required && !value) || value.length > max) {
    throw new InputError(`${label} must be ${required ? "1 to" : "at most"} ${max} characters.`);
  }
  return value;
}

export function emailAddress(form: FormData) {
  const email = text(form, "email", "Email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid email address.");
  return email;
}

export function choice<T extends string>(form: FormData, name: string, values: readonly T[]) {
  const value = values.find((option) => option === field(form, name));
  if (!value) throw new InputError(`Choose a valid ${name}.`);
  return value;
}

export function recordId(form: FormData, name: string) {
  const value = field(form, name);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)) throw new InputError(`Select a valid ${name}.`);
  return value;
}

export function webUrl(form: FormData) {
  const value = text(form, "url", "Website URL", 2048, false);
  if (!value) return "";
  try {
    const url = new URL(value);
    if (/^https?:\/\//i.test(value) && !url.username && !url.password) return value;
  } catch {}
  throw new InputError("Enter a website URL starting with https:// or http://.");
}

export function dueDate(form: FormData, name = "due") {
  const value = field(form, name);
  if (!value) return null;
  const date = new Date(value + "T12:00:00Z");
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) {
    throw new InputError("Enter a valid due date.");
  }
  return value;
}

export function hasCode(error: unknown, code: string) {
  return typeof error === "object" && error !== null && "code" in error && error.code === code;
}

export function actionError(error: unknown) {
  if (error instanceof InputError) return { error: error.message };
  console.error("Orbit database operation failed", error instanceof Error ? error.name : "UnknownError",
    typeof error === "object" && error !== null && "code" in error ? error.code : "");
  return { error: "Unable to complete the request. Check the database connection and try again." };
}
