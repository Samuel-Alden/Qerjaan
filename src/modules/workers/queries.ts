import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type ServiceArea = { id: string; district: string; name: string };

export type WorkerSettings = {
  isAvailable: boolean;
  acceptsPhysical: boolean;
  acceptsRemote: boolean;
};

export type MyLocation = {
  areaId: string;
  areaName: string;
  district: string;
  travelRadiusM: number;
};

/** Active neighbourhoods, ordered by district then name. No coordinates. */
export async function getServiceAreas(): Promise<ServiceArea[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_areas")
    .select("id, district, name")
    .order("district")
    .order("name");
  if (error) throw new Error(`service_areas failed: ${error.code}`);
  return data ?? [];
}

/**
 * Public worker settings of a profile, or null when it has none or is not
 * visible (RLS: active, worker-enabled profiles, or the owner).
 */
export async function getWorkerSettings(
  profileId: string,
): Promise<WorkerSettings | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("worker_settings")
    .select("is_available, accepts_physical, accepts_remote")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`worker_settings failed: ${error.code}`);
  return data
    ? {
        isAvailable: data.is_available,
        acceptsPhysical: data.accepts_physical,
        acceptsRemote: data.accepts_remote,
      }
    : null;
}

/** The signed-in worker's own service area (never coordinates), or null. */
export async function getMyLocation(
  profileId: string,
): Promise<MyLocation | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("worker_locations")
    .select("service_area_id, travel_radius_m, service_areas(name, district)")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`worker_locations failed: ${error.code}`);
  if (!data?.service_areas) return null;
  return {
    areaId: data.service_area_id,
    areaName: data.service_areas.name,
    district: data.service_areas.district,
    travelRadiusM: data.travel_radius_m,
  };
}
