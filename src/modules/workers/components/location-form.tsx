"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";
import {
  deleteMyLocation,
  findNearestArea,
  saveServiceArea,
  type WorkerFormState,
} from "../actions";
import type { MyLocation, ServiceArea } from "../queries";
import { coarsen, DEFAULT_TRAVEL_RADIUS_M, TRAVEL_RADII_M } from "../schemas";

const t = getDictionary().workers;
const initial: WorkerFormState = { status: "idle" };
const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

type GpsState =
  | { kind: "idle" }
  | { kind: "locating" }
  | { kind: "found"; message: string }
  | { kind: "failed"; message: string };

export function LocationForm({
  areas,
  location,
}: {
  areas: ServiceArea[];
  location: MyLocation | null;
}) {
  const [saveState, save, saving] = useActionState(saveServiceArea, initial);
  const [deleteState, remove, deleting] = useActionState(
    deleteMyLocation,
    initial,
  );
  const [areaId, setAreaId] = useState(location?.areaId ?? "");
  const [district, setDistrict] = useState(location?.district ?? "");
  const [gps, setGps] = useState<GpsState>({ kind: "idle" });

  const districts = [...new Set(areas.map((a) => a.district))];
  const areasInDistrict = areas.filter((a) => a.district === district);
  const busy = saving || deleting || gps.kind === "locating";

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setGps({ kind: "failed", message: t.locationDenied });
      return;
    }
    setGps({ kind: "locating" });
    // Only on this explicit click; one reading, no watching (SECURITY §6).
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        // Only a rounded position (about 1 km) leaves the device.
        const result = await findNearestArea({
          lat: coarsen(pos.coords.latitude),
          lng: coarsen(pos.coords.longitude),
        });
        if (!result.ok) {
          setGps({
            kind: "failed",
            message:
              result.reason === "outside" ? t.outsideArea : t.lookupFailed,
          });
          return;
        }
        const found = result.area;
        setDistrict(found.district);
        setAreaId(found.id);
        setGps({
          kind: "found",
          message: interpolate(t.located, {
            name: found.name,
            district: found.district,
          }),
        });
      },
      () => setGps({ kind: "failed", message: t.locationDenied }),
      { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 },
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">{t.locationIntro}</p>
      <p className="text-sm">
        {location
          ? interpolate(t.currentLocation, {
              name: location.areaName,
              district: location.district,
              km: String(location.travelRadiusM / 1000),
            })
          : t.noLocation}
      </p>

      <form action={save} className="grid gap-4">
        <FormMessage status={saveState.status} message={saveState.message} />
        <div className="grid gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={useMyLocation}
            disabled={busy}
            className="justify-self-start"
          >
            {t.useMyLocation}
          </Button>
          <p className="text-sm text-muted-foreground">{t.useMyLocationHint}</p>
          <p aria-live="polite" className="text-sm">
            {gps.kind === "locating" ? t.locating : null}
            {gps.kind === "found" || gps.kind === "failed" ? gps.message : null}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <label htmlFor="district" className="text-sm font-medium">
              {t.district}
            </label>
            <select
              id="district"
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setAreaId("");
              }}
              className={selectClass}
            >
              <option value="">{t.choose}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <label htmlFor="areaId" className="text-sm font-medium">
              {t.area}
            </label>
            <select
              id="areaId"
              name="areaId"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              disabled={!district}
              required
              className={selectClass}
            >
              <option value="">{t.choose}</option>
              {areasInDistrict.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid gap-2 sm:max-w-xs">
          <label htmlFor="travelRadiusM" className="text-sm font-medium">
            {t.radius}
          </label>
          <select
            id="travelRadiusM"
            name="travelRadiusM"
            defaultValue={location?.travelRadiusM ?? DEFAULT_TRAVEL_RADIUS_M}
            className={selectClass}
          >
            {TRAVEL_RADII_M.map((m) => (
              <option key={m} value={m}>
                {interpolate(t.radiusOption, { km: String(m / 1000) })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Button type="submit" disabled={busy || !areaId}>
            {t.saveLocation}
          </Button>
        </div>
      </form>

      <FormMessage status={deleteState.status} message={deleteState.message} />
      {location ? (
        <form action={remove}>
          <Button type="submit" variant="outline" disabled={busy}>
            {t.deleteLocation}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
