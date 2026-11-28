"use server";

import * as recovery from "@api/identity/authentication/recovery";
import * as invitations from "@api/identity/invitations/actions";
import { onboardOrganization } from "@api/platform/organizations/onboarding";
import { enterWorkspace } from "@api/platform/organizations/actions";

export async function completeAccountStep(form: FormData) {
  switch (form.get("mode")) {
    case "verify": return recovery.verifyEmail(form);
    case "resend": return recovery.resendVerification();
    case "forgot": return recovery.requestPasswordReset(form);
    case "reset": return recovery.resetPassword(form);
    case "invite": return invitations.acceptInvitation(form);
    case "dismiss": return invitations.dismissInvitation();
    case "onboarding": return onboardOrganization(form);
    case "select": return enterWorkspace(form);
    default: return { error: "This action is unavailable." };
  }
}
