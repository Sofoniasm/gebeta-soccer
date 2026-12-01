"use client";

import { PasswordInput } from "@/components/PasswordInput";
import { useT } from "@/components/LangProvider";
import { useActionState } from "react";
import { changePassword, type FormState } from "./actions";
import { Banner, inputClass, primaryButtonClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, undefined);
  const tr = useT();
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <PasswordInput name="password" autoComplete="new-password" required minLength={8} placeholder={tr("New password")} />
      <PasswordInput name="confirm" autoComplete="new-password" required minLength={8} placeholder={tr("Repeat new password")} />
      <button disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} {tr("Change password")}
      </button>
    </form>
  );
}
