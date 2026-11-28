export function registrationPolicies() {
  const { TERMS_URL, PRIVACY_URL, REGISTRATION_POLICY_VERSION } = process.env;
  if (!TERMS_URL || !PRIVACY_URL || !REGISTRATION_POLICY_VERSION) return null;
  const terms = new URL(TERMS_URL);
  const privacy = new URL(PRIVACY_URL);
  if (terms.protocol !== "https:" || privacy.protocol !== "https:" || REGISTRATION_POLICY_VERSION.length > 80) {
    throw new Error("Registration policies require HTTPS URLs and a version of at most 80 characters.");
  }
  return { terms: terms.href, privacy: privacy.href, version: REGISTRATION_POLICY_VERSION };
}
