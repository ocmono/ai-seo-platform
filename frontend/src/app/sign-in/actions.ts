"use server";

import { authenticate as authenticateOnServer } from "@api/identity/authentication/actions";

export async function authenticate(form: FormData) {
  return authenticateOnServer(form);
}
