"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { removeAvatar, uploadAvatar, type AvatarFormState } from "../actions";

const t = getDictionary().profiles.avatar;
const initial: AvatarFormState = { status: "idle" };

export function AvatarForm({
  hasAvatar,
  isBusiness,
}: {
  hasAvatar: boolean;
  isBusiness: boolean;
}) {
  const [uploadState, upload, uploading] = useActionState(
    uploadAvatar,
    initial,
  );
  const [removeState, remove, removing] = useActionState(removeAvatar, initial);
  const busy = uploading || removing;

  return (
    <div className="grid gap-3">
      <form action={upload} className="grid gap-3">
        <FormMessage
          status={uploadState.status}
          message={uploadState.message}
        />
        <div className="grid gap-2">
          <label htmlFor="avatar" className="text-sm font-medium">
            {isBusiness ? t.businessTitle : t.title}
          </label>
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            aria-describedby="avatar-hint"
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          />
          <p id="avatar-hint" className="text-sm text-muted-foreground">
            {t.hint}
          </p>
        </div>
        <div>
          <Button type="submit" disabled={busy}>
            {t.upload}
          </Button>
        </div>
      </form>
      {/* Outside the form: after a removal the form unmounts (no avatar left),
          but the confirmation must stay visible. */}
      <FormMessage status={removeState.status} message={removeState.message} />
      {hasAvatar ? (
        <form action={remove}>
          <Button type="submit" variant="outline" disabled={busy}>
            {t.remove}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
