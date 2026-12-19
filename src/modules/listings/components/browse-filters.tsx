"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import { findNearestArea } from "@/modules/workers/actions";
import { coarsen } from "@/modules/workers/schemas";
import type { ServiceArea } from "@/modules/workers/queries";
import { SORTS, WITHIN_KM, WORK_MODES, type BrowseFilters } from "../browse";
import type { CategoryWithSkills } from "../queries";
import { PRICE_TYPES } from "../schemas";

const dict = getDictionary();
const t = dict.browse;
const tw = dict.workers;
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * Search filters as a plain GET form: results are server-rendered from the
 * URL, so searches can be shared and work without JavaScript (except the
 * dependent dropdowns and the GPS button).
 */
export function BrowseFilters({
  categories,
  areas,
  filters,
}: {
  categories: CategoryWithSkills[];
  areas: ServiceArea[];
  filters: BrowseFilters;
}) {
  const [category, setCategory] = useState(filters.category ?? "");
  const initialArea = areas.find((a) => a.id === filters.area);
  const [district, setDistrict] = useState(initialArea?.district ?? "");
  const [area, setArea] = useState(filters.area ?? "");
  const [gps, setGps] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const skills = categories.find((c) => c.id === category)?.skills ?? [];
  const districts = [...new Set(areas.map((a) => a.district))];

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
        setArea(result.area.id);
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
    <form
      method="get"
      action="/listings"
      className="grid gap-4"
      aria-label={t.filters}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="category" label={t.category}>
          <select
            id="category"
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={selectClass}
          >
            <option value="">{t.any}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="skill" label={t.skill}>
          <select
            id="skill"
            name="skill"
            key={category}
            defaultValue={
              category === filters.category ? (filters.skill ?? "") : ""
            }
            disabled={!category}
            className={selectClass}
          >
            <option value="">{t.any}</option>
            {skills.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="mode" label={t.workMode}>
          <select
            id="mode"
            name="mode"
            defaultValue={filters.mode ?? ""}
            className={selectClass}
          >
            <option value="">{t.any}</option>
            {WORK_MODES.map((m) => (
              <option key={m} value={m}>
                {t.workModes[m]}
              </option>
            ))}
          </select>
        </Field>
        <Field id="price" label={t.priceType}>
          <select
            id="price"
            name="price"
            defaultValue={filters.price ?? ""}
            className={selectClass}
          >
            <option value="">{t.any}</option>
            {PRICE_TYPES.map((p) => (
              <option key={p} value={p}>
                {dict.listings.priceType[p]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <fieldset className="grid gap-3 rounded-lg border p-4">
        <legend className="px-1 text-sm font-medium">{t.locationTitle}</legend>
        <p className="text-sm text-muted-foreground">{t.locationHint}</p>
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
          <Field id="district" label={tw.district}>
            <select
              id="district"
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setArea("");
              }}
              className={selectClass}
            >
              <option value="">{t.any}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>
          <Field id="area" label={tw.area}>
            <select
              id="area"
              name="area"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              disabled={!district}
              className={selectClass}
            >
              <option value="">{t.any}</option>
              {areas
                .filter((a) => a.district === district)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field id="within" label={t.within}>
            <select
              id="within"
              name="within"
              defaultValue={String(filters.within ?? 10)}
              className={selectClass}
            >
              {WITHIN_KM.map((km) => (
                <option key={km} value={km}>
                  {interpolate(t.withinOption, { km: String(km) })}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-48">
          <Field id="sort" label={t.sort}>
            <select
              id="sort"
              name="sort"
              defaultValue={filters.sort ?? "newest"}
              className={selectClass}
            >
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {t.sorts[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Button type="submit">{t.apply}</Button>
        <Link href="/listings" className="text-sm underline underline-offset-4">
          {t.reset}
        </Link>
      </div>
    </form>
  );
}
