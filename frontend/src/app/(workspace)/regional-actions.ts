"use server";

import { updateRegion } from "@api/tenancy/regional-actions";

export async function saveOrganizationRegion(form: FormData) {
  return updateRegion(form, "organization");
}

export async function saveClientRegion(form: FormData) {
  return updateRegion(form, "client");
}
