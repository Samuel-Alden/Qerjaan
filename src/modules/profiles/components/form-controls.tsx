import type { ReactNode } from "react";
import { getDictionary } from "@/lib/i18n";
import { INDONESIAN_TIMEZONES } from "@/lib/time";

const fieldClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p id={id} className="text-sm text-destructive">
      {error}
    </p>
  ) : null;
}

export function TimezoneSelect({
  defaultValue,
  error,
}: {
  defaultValue: string;
  error?: string;
}) {
  const t = getDictionary().profiles;
  return (
    <div className="grid gap-2">
      <label htmlFor="timezone" className="text-sm font-medium">
        {t.fields.timezone}
      </label>
      <select
        id="timezone"
        name="timezone"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "timezone-error" : undefined}
        className={fieldClass}
      >
        {INDONESIAN_TIMEZONES.map((tz) => (
          <option key={tz} value={tz}>
            {t.timezones[tz]}
          </option>
        ))}
      </select>
      <FieldError id="timezone-error" error={error} />
    </div>
  );
}

export function Checkbox({
  name,
  label,
  hint,
  defaultChecked,
  error,
  required,
  disabled,
}: {
  name: string;
  label: ReactNode;
  hint?: string;
  defaultChecked?: boolean;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const describedBy =
    [hint ? `${name}-hint` : null, error ? `${name}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="grid gap-1">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="mt-0.5 size-4 accent-primary"
        />
        <span className="grid gap-0.5">
          <span className="font-medium">{label}</span>
          {hint ? (
            <span id={`${name}-hint`} className="text-muted-foreground">
              {hint}
            </span>
          ) : null}
        </span>
      </label>
      <FieldError id={`${name}-error`} error={error} />
    </div>
  );
}
