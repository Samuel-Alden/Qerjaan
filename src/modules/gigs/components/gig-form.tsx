"use client";

import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  timezoneAbbreviation,
  utcToLocalInput,
  type IndonesianTimezone,
} from "@/lib/time";
import type { CategoryWithSkills } from "@/modules/listings/queries";
import { FieldError } from "@/modules/profiles/components/form-controls";
import { findNearestArea } from "@/modules/workers/actions";
import type { ServiceArea } from "@/modules/workers/queries";
import { coarsen } from "@/modules/workers/schemas";
import { saveGig, type GigFormState } from "../actions";
import type { GigDetail } from "../queries";
import {
  BUDGET_TYPES,
  GIG_DELIVERY_MODES,
  GIG_MAX_SKILLS,
  SCHEDULE_TYPES,
  SEARCH_RADII_KM,
  type BudgetType,
  type GigDeliveryMode,
  type ScheduleType,
} from "../schemas";

const dict = getDictionary();
const t = dict.gigs;
const tw = dict.workers;
const initial: GigFormState = { status: "idle" };
const controlClass =
  "w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive";

function Select({
  id,
  label,
  error,
  children,
  ...props
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
} & React.ComponentProps<"select">) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${controlClass} h-9`}
        {...props}
      >
        {children}
      </select>
      <FieldError id={`${id}-error`} error={error} />
    </div>
  );
}

function TextArea({
  id,
  label,
  hint,
  error,
  rows,
  maxLength,
  defaultValue,
}: {
  id: string;
  label: string;
  hint: string;
  error?: string;
  rows: number;
  maxLength: number;
  defaultValue: string;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        name={id}
        rows={rows}
        maxLength={maxLength}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        className={`${controlClass} py-2`}
      />
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </p>
      <FieldError id={`${id}-error`} error={error} />
    </div>
  );
}

/** Defaults for "Undang dengan layanan ini" (OQ-9): a new gig from a listing. */
export type GigPrefill = {
  listingId: string;
  workerProfileId: string;
  title: string;
  categoryId: string;
  skillIds: string[];
  deliveryMode: GigDeliveryMode | null;
  budgetAmountIdr: number | null;
};

export function GigForm({
  categories,
  areas,
  timezone,
  gig,
  prefill,
  errorMessage,
}: {
  categories: CategoryWithSkills[];
  areas: ServiceArea[];
  timezone: IndonesianTimezone;
  gig?: GigDetail;
  prefill?: GigPrefill;
  /** A publish error carried over from a redirect (already a known message). */
  errorMessage?: string | null;
}) {
  const [state, action, pending] = useActionState(saveGig, initial);
  const v = state.values;
  const errors = state.fieldErrors ?? {};
  const str = (key: string, fallback: string) =>
    typeof v?.[key] === "string" ? (v[key] as string) : fallback;
  const local = (iso: string | null | undefined) =>
    iso ? utcToLocalInput(iso, timezone) : "";

  const [categoryId, setCategoryId] = useState(
    str("categoryId", gig?.categoryId ?? prefill?.categoryId ?? ""),
  );
  const [skillIds, setSkillIds] = useState<string[]>(
    Array.isArray(v?.skillIds)
      ? (v.skillIds as string[])
      : (gig?.skills.map((s) => s.id) ?? prefill?.skillIds ?? []),
  );
  const [mode, setMode] = useState<GigDeliveryMode | "">(
    (str(
      "deliveryMode",
      gig?.deliveryMode ?? prefill?.deliveryMode ?? "",
    ) as GigDeliveryMode) || "",
  );
  const [budgetType, setBudgetType] = useState<BudgetType | "">(
    (str(
      "budgetType",
      gig?.budgetType ?? (prefill?.budgetAmountIdr ? "fixed" : ""),
    ) as BudgetType) || "",
  );
  const [scheduleType, setScheduleType] = useState<ScheduleType | "">(
    (str("scheduleType", gig?.scheduleType ?? "") as ScheduleType) || "",
  );
  const initialArea = areas.find(
    (a) => a.id === str("areaId", gig?.location?.areaId ?? ""),
  );
  const [district, setDistrict] = useState(initialArea?.district ?? "");
  const [areaId, setAreaId] = useState(initialArea?.id ?? "");
  const [gps, setGps] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const skills = categories.find((c) => c.id === categoryId)?.skills ?? [];
  const districts = [...new Set(areas.map((a) => a.district))];
  const canPublish = !gig || gig.status === "draft";
  const tzHint = interpolate(t.fields.timezoneHint, {
    tz: timezoneAbbreviation(timezone),
  });

  function toggleSkill(id: string, checked: boolean) {
    setSkillIds((ids) =>
      checked ? [...ids, id] : ids.filter((x) => x !== id),
    );
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setGps(tw.locationDenied);
      return;
    }
    setLocating(true);
    // Only on this click; one reading, rounded to about 1 km before sending.
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const result = await findNearestArea({
          lat: coarsen(pos.coords.latitude),
          lng: coarsen(pos.coords.longitude),
        });
        setLocating(false);
        if (!result.ok) {
          setGps(
            result.reason === "outside" ? tw.outsideArea : tw.lookupFailed,
          );
          return;
        }
        setDistrict(result.area.district);
        setAreaId(result.area.id);
        setGps(
          interpolate(tw.located, {
            name: result.area.name,
            district: result.area.district,
          }),
        );
      },
      () => {
        setLocating(false);
        setGps(tw.locationDenied);
      },
      { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 },
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      {gig ? <input type="hidden" name="gigId" value={gig.id} /> : null}
      {prefill ? (
        <>
          <input type="hidden" name="fromListingId" value={prefill.listingId} />
          <input
            type="hidden"
            name="inviteWorkerId"
            value={prefill.workerProfileId}
          />
        </>
      ) : null}
      <FormMessage
        status={
          state.status === "idle" && errorMessage ? "error" : state.status
        }
        message={
          state.message ??
          (state.status === "idle" ? (errorMessage ?? undefined) : undefined)
        }
      />

      <FormField
        id="title"
        label={t.fields.title}
        hint={t.fields.titleHint}
        required
        maxLength={100}
        defaultValue={str("title", gig?.title ?? prefill?.title ?? "")}
        error={errors.title}
      />
      <TextArea
        id="description"
        label={t.fields.description}
        hint={t.fields.descriptionHint}
        rows={6}
        maxLength={4000}
        defaultValue={str("description", gig?.description ?? "")}
        error={errors.description}
      />
      <TextArea
        id="deliverables"
        label={t.fields.deliverables}
        hint={t.fields.deliverablesHint}
        rows={3}
        maxLength={2000}
        defaultValue={str("deliverables", gig?.deliverables ?? "")}
        error={errors.deliverables}
      />

      <Select
        id="categoryId"
        name="categoryId"
        label={t.fields.category}
        value={categoryId}
        onChange={(e) => {
          setCategoryId(e.target.value);
          setSkillIds([]);
        }}
        error={errors.categoryId}
      >
        <option value="">{t.fields.choose}</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>

      {categoryId ? (
        <fieldset className="grid gap-2" aria-describedby="skills-hint">
          <legend className="text-sm font-medium">{t.fields.skills}</legend>
          <p id="skills-hint" className="text-sm text-muted-foreground">
            {t.fields.skillsHint}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {skills.map((s) => {
              const checked = skillIds.includes(s.id);
              return (
                <label key={s.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="skillIds"
                    value={s.id}
                    checked={checked}
                    disabled={!checked && skillIds.length >= GIG_MAX_SKILLS}
                    onChange={(e) => toggleSkill(s.id, e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  {s.name}
                </label>
              );
            })}
          </div>
          <FieldError id="skillIds-error" error={errors.skillIds} />
        </fieldset>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.fields.deliveryMode}</legend>
        {GIG_DELIVERY_MODES.map((m) => (
          <label key={m} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="deliveryMode"
              value={m}
              checked={mode === m}
              onChange={() => setMode(m)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span className="grid">
              <span className="font-medium">{t.deliveryMode[m]}</span>
              <span className="text-muted-foreground">
                {t.deliveryModeHint[m]}
              </span>
            </span>
          </label>
        ))}
        <FieldError id="deliveryMode-error" error={errors.deliveryMode} />
      </fieldset>

      {mode === "physical" ? (
        <fieldset className="grid gap-3 rounded-lg border p-4">
          <legend className="px-1 text-sm font-medium">
            {t.fields.location}
          </legend>
          <p className="text-sm text-muted-foreground">
            {t.fields.locationHint}
          </p>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={useMyLocation}
              disabled={locating}
            >
              {tw.useMyLocation}
            </Button>
            <p aria-live="polite" className="mt-1 text-sm">
              {locating ? tw.locating : gps}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select
              id="district"
              label={tw.district}
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setAreaId("");
              }}
            >
              <option value="">{t.fields.choose}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
            <Select
              id="areaId"
              name="areaId"
              label={tw.area}
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              disabled={!district}
              error={errors.areaId}
            >
              <option value="">{t.fields.choose}</option>
              {areas
                .filter((a) => a.district === district)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </Select>
            <Select
              id="radiusKm"
              name="radiusKm"
              label={t.fields.radius}
              defaultValue={str(
                "radiusKm",
                gig?.location
                  ? String(gig.location.searchRadiusM / 1000)
                  : "10",
              )}
              error={errors.radiusKm}
            >
              {SEARCH_RADII_KM.map((km) => (
                <option key={km} value={km}>
                  {interpolate(tw.radiusOption, { km })}
                </option>
              ))}
            </Select>
          </div>
          <FormField
            id="address"
            label={t.fields.address}
            hint={t.fields.addressHint}
            maxLength={300}
            autoComplete="off"
            defaultValue={str("address", gig?.location?.address ?? "")}
            error={errors.address}
          />
        </fieldset>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.fields.budgetType}</legend>
        <div className="flex flex-wrap gap-4">
          {BUDGET_TYPES.map((b) => (
            <label key={b} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="budgetType"
                value={b}
                checked={budgetType === b}
                onChange={() => setBudgetType(b)}
                className="size-4 accent-primary"
              />
              {t.budgetType[b]}
            </label>
          ))}
        </div>
        <FieldError id="budgetType-error" error={errors.budgetType} />
      </fieldset>

      {budgetType === "fixed" ? (
        <FormField
          id="budgetAmount"
          label={t.fields.budgetAmount}
          hint={t.fields.budgetHint}
          inputMode="numeric"
          autoComplete="off"
          defaultValue={str(
            "budgetAmount",
            gig?.budgetMinIdr
              ? String(gig.budgetMinIdr)
              : prefill?.budgetAmountIdr
                ? String(prefill.budgetAmountIdr)
                : "",
          )}
          error={errors.budgetAmount}
        />
      ) : null}
      {budgetType === "range" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="budgetMin"
            label={t.fields.budgetMin}
            hint={t.fields.budgetHint}
            inputMode="numeric"
            autoComplete="off"
            defaultValue={str(
              "budgetMin",
              gig?.budgetMinIdr ? String(gig.budgetMinIdr) : "",
            )}
            error={errors.budgetMin}
          />
          <FormField
            id="budgetMax"
            label={t.fields.budgetMax}
            inputMode="numeric"
            autoComplete="off"
            defaultValue={str(
              "budgetMax",
              gig?.budgetMaxIdr ? String(gig.budgetMaxIdr) : "",
            )}
            error={errors.budgetMax}
          />
        </div>
      ) : null}
      {budgetType && budgetType !== "negotiable" ? (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="budgetStrict"
            defaultChecked={
              v ? v.budgetStrict === "on" : (gig?.budgetIsStrict ?? false)
            }
            className="mt-0.5 size-4 accent-primary"
          />
          <span className="grid">
            <span className="font-medium">{t.fields.budgetStrict}</span>
            <span className="text-muted-foreground">
              {t.fields.budgetStrictHint}
            </span>
          </span>
        </label>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.fields.scheduleType}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {SCHEDULE_TYPES.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="scheduleType"
                value={s}
                checked={scheduleType === s}
                onChange={() => setScheduleType(s)}
                className="size-4 accent-primary"
              />
              {t.scheduleType[s]}
            </label>
          ))}
        </div>
        <FieldError id="scheduleType-error" error={errors.scheduleType} />
      </fieldset>

      {scheduleType === "at" || scheduleType === "window" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="startsAt"
            type="datetime-local"
            label={scheduleType === "at" ? t.fields.at : t.fields.startsAt}
            hint={tzHint}
            defaultValue={str("startsAt", local(gig?.startsAt))}
            error={errors.startsAt}
          />
          {scheduleType === "window" ? (
            <FormField
              id="endsAt"
              type="datetime-local"
              label={t.fields.endsAt}
              defaultValue={str("endsAt", local(gig?.endsAt))}
              error={errors.endsAt}
            />
          ) : null}
        </div>
      ) : null}
      {scheduleType === "deadline" ? (
        <FormField
          id="deadlineAt"
          type="datetime-local"
          label={t.fields.deadlineAt}
          hint={tzHint}
          defaultValue={str("deadlineAt", local(gig?.deadlineAt))}
          error={errors.deadlineAt}
        />
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          variant={canPublish ? "outline" : "default"}
        >
          {gig && gig.status !== "draft" ? t.actions.save : t.actions.saveDraft}
        </Button>
        {canPublish ? (
          <Button
            type="submit"
            name="intent"
            value="publish"
            disabled={pending}
          >
            {t.actions.saveAndPublish}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
