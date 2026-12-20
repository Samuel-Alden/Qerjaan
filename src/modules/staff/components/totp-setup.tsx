"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  type EnrollResult,
  startTotpEnrollment,
  verifyTotp,
  type VerifyState,
} from "../actions";

const t = getDictionary().staff;
const initial: VerifyState = { status: "idle" };

/** Enrol an authenticator app, or verify this session with an existing one. */
export function TotpSetup({ factorId }: { factorId: string | null }) {
  const [enrolment, setEnrolment] = useState<EnrollResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [state, action, pending] = useActionState(verifyTotp, initial);
  const activeFactor = enrolment?.ok ? enrolment.factorId : factorId;

  return (
    <div className="grid gap-4">
      <FormMessage status={state.status} message={state.message} />
      {!factorId && !enrolment?.ok ? (
        <div>
          {enrolment && !enrolment.ok ? (
            <FormMessage status="error" message={enrolment.message} />
          ) : null}
          <Button
            type="button"
            disabled={starting}
            onClick={async () => {
              setStarting(true);
              setEnrolment(await startTotpEnrollment());
              setStarting(false);
            }}
          >
            {t.enroll}
          </Button>
        </div>
      ) : null}
      {enrolment?.ok ? (
        <div className="grid gap-2">
          <p className="text-sm">{t.scan}</p>
          {/* An SVG data URL produced by Supabase Auth. */}
          <Image
            src={enrolment.qrCode}
            alt="QR"
            width={192}
            height={192}
            unoptimized
          />
          <p className="break-all text-sm" data-testid="totp-secret">
            {interpolate(t.secret, { secret: enrolment.secret })}
          </p>
        </div>
      ) : null}
      {activeFactor ? (
        <form action={action} className="grid max-w-xs gap-3">
          <input type="hidden" name="factorId" value={activeFactor} />
          <FormField
            id="code"
            label={t.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <div>
            <Button type="submit" disabled={pending}>
              {t.verify}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
