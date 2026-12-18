"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { Checkbox } from "@/modules/profiles/components/form-controls";
import { saveWorkerSettings, type WorkerFormState } from "../actions";
import type { WorkerSettings } from "../queries";

const t = getDictionary().workers;
const initial: WorkerFormState = { status: "idle" };

export function WorkerSettingsForm({
  settings,
  hasLocation,
}: {
  settings: WorkerSettings | null;
  hasLocation: boolean;
}) {
  const [state, action, pending] = useActionState(saveWorkerSettings, initial);
  const s = settings ?? {
    isAvailable: true,
    acceptsPhysical: false,
    acceptsRemote: true,
  };

  return (
    <form action={action} className="grid gap-4">
      <FormMessage status={state.status} message={state.message} />
      <Checkbox
        name="isAvailable"
        label={t.available}
        hint={t.availableHint}
        defaultChecked={s.isAvailable}
      />
      <fieldset className="grid gap-3">
        <legend className="text-sm font-medium">{t.modes}</legend>
        <Checkbox
          name="acceptsPhysical"
          label={t.physical}
          hint={hasLocation ? undefined : t.physicalNeedsLocation}
          defaultChecked={s.acceptsPhysical && hasLocation}
          disabled={!hasLocation}
        />
        <Checkbox
          name="acceptsRemote"
          label={t.remote}
          defaultChecked={s.acceptsRemote}
        />
      </fieldset>
      <div>
        <Button type="submit" disabled={pending}>
          {t.saveSettings}
        </Button>
      </div>
    </form>
  );
}
