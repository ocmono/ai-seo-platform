"use server";

import { signOut as signOutOnServer } from "@api/identity/authentication/actions";
import { enterWorkspace as enterWorkspaceOnServer } from "@api/platform/organizations/actions";
import { deleteProject as deleteProjectOnServer, saveRecord as saveRecordOnServer } from "@api/modules/clients/actions";
import { manageMember as manageMemberOnServer } from "@api/identity/memberships/actions";

export async function signOut() {
  return signOutOnServer();
}

export async function enterWorkspace(form: FormData) {
  return enterWorkspaceOnServer(form);
}

export async function saveRecord(form: FormData) {
  return saveRecordOnServer(form);
}

export async function deleteProject(form: FormData) {
  return deleteProjectOnServer(form);
}

export async function manageMember(form: FormData) {
  return manageMemberOnServer(form);
}
