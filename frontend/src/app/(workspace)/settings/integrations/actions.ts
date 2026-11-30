"use server";

import { availableModels, configureIntegration as configureIntegrationOnServer, runSeoAudit as runSeoAuditOnServer, saveEngine as saveEngineOnServer } from "@api/modules/integrations/actions";
import { testEngine as testEngineOnServer } from "@api/modules/integrations/actions";

export async function saveEngine(form: FormData) {
  return saveEngineOnServer(form);
}

export async function testEngine(form: FormData) {
  return testEngineOnServer(form);
}

export async function loadModels(form: FormData) {
  return availableModels(form);
}

export async function runSeoAudit(form: FormData) {
  return runSeoAuditOnServer(form);
}

export async function configureIntegration(form: FormData) {
  return configureIntegrationOnServer(form);
}
