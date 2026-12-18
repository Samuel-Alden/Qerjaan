"use client";

import { useActionState, useState } from "react";
import { FormField, FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import { FieldError } from "@/modules/profiles/components/form-controls";
import { saveListing, type ListingFormState } from "../actions";
import type { CategoryWithSkills, ListingDetail } from "../queries";
import {
  DELIVERY_MODES,
  LISTING_MAX_SKILLS,
  PRICE_TYPES,
  type PriceType,
} from "../schemas";

const t = getDictionary().listings;
const initial: ListingFormState = { status: "idle" };
const controlClass =
  "w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function ListingForm({
  categories,
  listing,
  errorMessage,
}: {
  categories: CategoryWithSkills[];
  listing?: ListingDetail;
  /** A publish error carried over from a redirect (already a known message). */
  errorMessage?: string | null;
}) {
  const [state, action, pending] = useActionState(saveListing, initial);
  const v = state.values;
  const errors = state.fieldErrors ?? {};
  const str = (key: string, fallback: string) =>
    typeof v?.[key] === "string" ? (v[key] as string) : fallback;

  const [categoryId, setCategoryId] = useState(
    str("categoryId", listing?.categoryId ?? ""),
  );
  const [skillIds, setSkillIds] = useState<string[]>(
    Array.isArray(v?.skillIds)
      ? (v.skillIds as string[])
      : (listing?.skills.map((s) => s.id) ?? []),
  );
  const [priceType, setPriceType] = useState<PriceType | "">(
    (str("priceType", listing?.priceType ?? "") as PriceType) || "",
  );

  const skills = categories.find((c) => c.id === categoryId)?.skills ?? [];
  const isActive = listing?.status === "active";
  const canPublish =
    !listing || listing.status === "draft" || listing.status === "paused";

  function toggleSkill(id: string, checked: boolean) {
    setSkillIds((ids) =>
      checked ? [...ids, id] : ids.filter((x) => x !== id),
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      {listing ? (
        <input type="hidden" name="listingId" value={listing.id} />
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
        defaultValue={str("title", listing?.title ?? "")}
        error={errors.title}
      />

      <div className="grid gap-2">
        <label htmlFor="description" className="text-sm font-medium">
          {t.fields.description}
        </label>
        <textarea
          id="description"
          name="description"
          rows={6}
          maxLength={4000}
          required
          defaultValue={str("description", listing?.description ?? "")}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={`description-hint${errors.description ? " description-error" : ""}`}
          className={`${controlClass} py-2`}
        />
        <p id="description-hint" className="text-sm text-muted-foreground">
          {t.fields.descriptionHint}
        </p>
        <FieldError id="description-error" error={errors.description} />
      </div>

      <div className="grid gap-2">
        <label htmlFor="categoryId" className="text-sm font-medium">
          {t.fields.category}
        </label>
        <select
          id="categoryId"
          name="categoryId"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setSkillIds([]);
          }}
          aria-invalid={errors.categoryId ? true : undefined}
          className={`${controlClass} h-9`}
        >
          <option value="">{t.fields.choose}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <FieldError id="categoryId-error" error={errors.categoryId} />
      </div>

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
                    disabled={!checked && skillIds.length >= LISTING_MAX_SKILLS}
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
        {DELIVERY_MODES.map((m) => (
          <label key={m} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="deliveryMode"
              value={m}
              defaultChecked={
                str("deliveryMode", listing?.deliveryMode ?? "") === m
              }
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

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t.fields.priceType}</legend>
        <div className="flex flex-wrap gap-4">
          {PRICE_TYPES.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="priceType"
                value={p}
                checked={priceType === p}
                onChange={() => setPriceType(p)}
                className="size-4 accent-primary"
              />
              {t.priceType[p]}
            </label>
          ))}
        </div>
        <FieldError id="priceType-error" error={errors.priceType} />
      </fieldset>

      {priceType && priceType !== "quote" ? (
        <FormField
          id="price"
          label={t.fields.price}
          hint={t.fields.priceHint}
          inputMode="numeric"
          autoComplete="off"
          defaultValue={str(
            "price",
            listing?.priceIdr ? String(listing.priceIdr) : "",
          )}
          error={errors.price}
        />
      ) : null}

      <FormField
        id="leadTime"
        label={t.fields.leadTime}
        hint={t.fields.leadTimeHint}
        maxLength={100}
        defaultValue={str("leadTime", listing?.leadTime ?? "")}
        error={errors.leadTime}
      />

      <div className="flex flex-wrap gap-3">
        <Button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          variant={canPublish ? "outline" : "default"}
        >
          {listing && listing.status !== "draft"
            ? t.actions.save
            : t.actions.saveDraft}
        </Button>
        {canPublish && !isActive ? (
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
