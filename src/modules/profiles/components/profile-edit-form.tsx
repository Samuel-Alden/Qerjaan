"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { updateProfile, type ProfileFormState } from "../actions";
import { Checkbox, FieldError, TimezoneSelect } from "./form-controls";

const t = getDictionary().profiles;
const initial: ProfileFormState = { status: "idle" };

export function ProfileEditForm({
  profile,
}: {
  profile: {
    display_name: string;
    bio: string | null;
    timezone: string;
    is_client_enabled: boolean;
    is_worker_enabled: boolean;
  };
}) {
  const [state, action, pending] = useActionState(updateProfile, initial);
  const v = state.status === "error" ? state.values : undefined;
  const errors = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <FormField
        id="displayName"
        label={t.fields.displayName}
        required
        maxLength={80}
        defaultValue={v?.displayName ?? profile.display_name}
        error={errors.displayName}
      />
      <div className="grid gap-2">
        <label htmlFor="bio" className="text-sm font-medium">
          {t.fields.bio}
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={2000}
          defaultValue={v?.bio ?? profile.bio ?? ""}
          aria-invalid={errors.bio ? true : undefined}
          aria-describedby={`bio-hint${errors.bio ? " bio-error" : ""}`}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <p id="bio-hint" className="text-sm text-muted-foreground">
          {t.fields.bioHint}
        </p>
        <FieldError id="bio-error" error={errors.bio} />
      </div>
      <TimezoneSelect
        defaultValue={v?.timezone ?? profile.timezone}
        error={errors.timezone}
      />
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">{t.fields.capabilities}</legend>
        <Checkbox
          name="isClientEnabled"
          label={t.capabilities.client}
          hint={t.capabilities.clientHint}
          defaultChecked={
            v ? v.isClientEnabled === "on" : profile.is_client_enabled
          }
        />
        <Checkbox
          name="isWorkerEnabled"
          label={t.capabilities.worker}
          hint={t.capabilities.workerHint}
          defaultChecked={
            v ? v.isWorkerEnabled === "on" : profile.is_worker_enabled
          }
        />
      </fieldset>
      <Button type="submit" disabled={pending}>
        {t.edit.submit}
      </Button>
    </form>
  );
}
