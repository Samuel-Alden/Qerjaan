"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import {
  coarsen,
  positionSchema,
  serviceAreaSchema,
  unavailabilityIdSchema,
  unavailabilitySchema,
  workerSettingsSchema,
} from "./schemas";

export type WorkerFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

function messageFor(code: string | undefined): string {
  const dict = getDictionary();
  const e = dict.workers.errors;
  switch (code) {
    case "NO_WORK_MODE":
      return e.noWorkMode;
    case "LOCATION_REQUIRED":
      return e.locationRequired;
    case "INVALID_RADIUS":
      return e.invalidRadius;
    case "AREA_NOT_AVAILABLE":
      return e.areaNotAvailable;
    case "WORKER_NOT_ENABLED":
      return e.workerNotEnabled;
    case "PROFILE_NOT_ACTIVE":
      return dict.profiles.errors.suspended;
    default:
      return dict.auth.errors.generic;
  }
}

/** Re-checks the session and returns the caller's profile id. */
async function requireProfileId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  return profile.id;
}

function done(profileId: string, message: string): WorkerFormState {
  revalidatePath("/dashboard");
  revalidatePath(`/profiles/${profileId}`);
  return { status: "success", message };
}

export async function saveWorkerSettings(
  _prev: WorkerFormState,
  formData: FormData,
): Promise<WorkerFormState> {
  const profileId = await requireProfileId();
  const parsed = workerSettingsSchema.safeParse(
    Object.fromEntries(formData.entries()),
  );
  if (!parsed.success)
    return { status: "error", message: messageFor(undefined) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_worker_settings", {
    p_is_available: parsed.data.isAvailable,
    p_accepts_physical: parsed.data.acceptsPhysical,
    p_accepts_remote: parsed.data.acceptsRemote,
  });
  if (error) return { status: "error", message: messageFor(error.message) };
  return done(profileId, getDictionary().workers.settingsSaved);
}

export async function saveServiceArea(
  _prev: WorkerFormState,
  formData: FormData,
): Promise<WorkerFormState> {
  const profileId = await requireProfileId();
  const parsed = serviceAreaSchema.safeParse({
    areaId: formData.get("areaId"),
    travelRadiusM: formData.get("travelRadiusM"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: getDictionary().workers.errors.areaNotAvailable,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_service_area", {
    p_area_id: parsed.data.areaId,
    p_travel_radius_m: parsed.data.travelRadiusM,
  });
  if (error) return { status: "error", message: messageFor(error.message) };
  return done(profileId, getDictionary().workers.locationSaved);
}

export async function deleteMyLocation(): Promise<WorkerFormState> {
  const profileId = await requireProfileId();
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_location");
  if (error) return { status: "error", message: messageFor(error.message) };
  return done(profileId, getDictionary().workers.locationDeleted);
}

export type NearestAreaResult =
  | { ok: true; area: { id: string; name: string; district: string } }
  | { ok: false; reason: "outside" | "error" };

/**
 * The nearest neighbourhood to a browser position, for the optional GPS
 * buttons (worker service area, listing search). Anyone may use it: it only
 * returns public neighbourhood names. The position arrives already rounded to
 * about 1 km, is rounded again here, used once, and never stored or logged.
 */
export async function findNearestArea(
  position: unknown,
): Promise<NearestAreaResult> {
  const parsed = positionSchema.safeParse(position);
  if (!parsed.success) return { ok: false, reason: "error" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_nearest_service_area", {
    p_lat: coarsen(parsed.data.lat),
    p_lng: coarsen(parsed.data.lng),
  });
  if (error) return { ok: false, reason: "error" };
  const area = data?.[0];
  return area ? { ok: true, area } : { ok: false, reason: "outside" };
}

function unavailabilityMessage(code: string | undefined): string {
  const dict = getDictionary();
  const e = dict.unavailability.errors;
  switch (code) {
    case "INVALID_DATES":
      return e.invalidDates;
    case "DATES_IN_PAST":
      return e.inPast;
    case "DATES_TOO_FAR":
      return e.tooFar;
    case "UNAVAILABILITY_LIMIT_REACHED":
      return e.limitReached;
    case "UNAVAILABILITY_NOT_FOUND":
      return e.notFound;
    case "RATE_LIMITED":
      return e.rateLimited;
    default:
      return messageFor(code);
  }
}

/** Adds an unavailable date range (M10). Private to the worker. */
export async function addUnavailability(
  _prev: WorkerFormState,
  formData: FormData,
): Promise<WorkerFormState> {
  await requireProfileId();
  const parsed = unavailabilitySchema.safeParse({
    startsOn: formData.get("startsOn"),
    endsOn: formData.get("endsOn"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: getDictionary().unavailability.errors.invalidDates,
    };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_my_unavailability", {
    p_starts_on: parsed.data.startsOn,
    p_ends_on: parsed.data.endsOn,
  });
  if (error)
    return { status: "error", message: unavailabilityMessage(error.message) };
  revalidatePath("/dashboard");
  return { status: "success", message: getDictionary().unavailability.added };
}

export async function removeUnavailability(
  _prev: WorkerFormState,
  formData: FormData,
): Promise<WorkerFormState> {
  await requireProfileId();
  const parsed = unavailabilityIdSchema.safeParse(formData.get("id"));
  if (!parsed.success) {
    return {
      status: "error",
      message: getDictionary().unavailability.errors.notFound,
    };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_my_unavailability", {
    p_id: parsed.data,
  });
  if (error)
    return { status: "error", message: unavailabilityMessage(error.message) };
  revalidatePath("/dashboard");
  return { status: "success", message: getDictionary().unavailability.removed };
}
