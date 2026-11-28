"use server";

import { updateOrganization, updateCredential } from "@api/platform/organizations/actions";

export async function saveOrganization(form: FormData) {
  return updateOrganization(form);
}

export async function saveCredential(form: FormData) {
  return updateCredential(form);
}
