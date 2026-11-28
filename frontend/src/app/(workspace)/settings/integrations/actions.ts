"use server";

import { saveEngine as saveEngineOnServer } from "@api/modules/integrations/actions";
import { testEngine as testEngineOnServer } from "@api/modules/integrations/actions";

export async function saveEngine(form: FormData) {
  return saveEngineOnServer(form);
}

export async function testEngine(form: FormData) {
  return testEngineOnServer(form);
}
