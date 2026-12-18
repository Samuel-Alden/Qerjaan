import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { DeliveryMode, ListingStatus, PriceType } from "./schemas";

export type ListingSummary = {
  id: string;
  title: string;
  categoryName: string;
  deliveryMode: DeliveryMode;
  priceType: PriceType;
  priceIdr: number | null;
  status: ListingStatus;
  pauseReason: string | null;
  isHidden: boolean;
};

export type ListingDetail = ListingSummary & {
  ownerProfileId: string;
  categoryId: string;
  description: string;
  leadTime: string | null;
  skills: { id: string; name: string }[];
};

export type CategoryWithSkills = {
  id: string;
  name: string;
  skills: { id: string; name: string }[];
};

// Columns everyone may read. `pause_reason` and `is_hidden` are granted to
// signed-in users only (owner and moderator views).
const PUBLIC_DETAIL =
  "id, owner_profile_id, category_id, title, description, delivery_mode, price_type, price_idr, lead_time_text, status, categories(name_id), service_listing_skills(skill_id, skills(name_id))";
const OWNER_DETAIL = `${PUBLIC_DETAIL}, pause_reason, is_hidden`;

type DetailRow = {
  id: string;
  owner_profile_id: string;
  category_id: string;
  title: string;
  description: string;
  delivery_mode: DeliveryMode;
  price_type: PriceType;
  price_idr: number | null;
  lead_time_text: string | null;
  status: ListingStatus;
  pause_reason?: string | null;
  is_hidden?: boolean;
  categories: { name_id: string } | null;
  service_listing_skills: {
    skill_id: string;
    skills: { name_id: string } | null;
  }[];
};

function toDetail(r: DetailRow): ListingDetail {
  return {
    id: r.id,
    ownerProfileId: r.owner_profile_id,
    categoryId: r.category_id,
    title: r.title,
    description: r.description,
    categoryName: r.categories?.name_id ?? "",
    deliveryMode: r.delivery_mode,
    priceType: r.price_type,
    priceIdr: r.price_idr,
    leadTime: r.lead_time_text,
    status: r.status,
    pauseReason: r.pause_reason ?? null,
    isHidden: r.is_hidden ?? false,
    // RLS drops skills that are no longer usable.
    skills: r.service_listing_skills.flatMap((s) =>
      s.skills ? [{ id: s.skill_id, name: s.skills.name_id }] : [],
    ),
  };
}

/** All of a worker's own listings (any status), newest first. */
export async function getMyListings(
  profileId: string,
): Promise<ListingDetail[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_listings")
    .select(OWNER_DETAIL)
    .eq("owner_profile_id", profileId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`service_listings failed: ${error.code}`);
  return ((data ?? []) as unknown as DetailRow[]).map(toDetail);
}

/**
 * One listing the caller may see: active listings for anyone; owners and
 * moderators also see other statuses (RLS decides). Null if not visible.
 * Public columns only; use getMyListing for the owner's editing view.
 */
export async function getListing(id: string): Promise<ListingDetail | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_listings")
    .select(PUBLIC_DETAIL)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`service_listings failed: ${error.code}`);
  return data ? toDetail(data as unknown as DetailRow) : null;
}

/** One of the caller's own listings with owner-only fields, or null. */
export async function getMyListing(
  id: string,
  profileId: string,
): Promise<ListingDetail | null> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_listings")
    .select(OWNER_DETAIL)
    .eq("id", id)
    .eq("owner_profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`service_listings failed: ${error.code}`);
  return data ? toDetail(data as unknown as DetailRow) : null;
}

/** Active listings of a profile, as the public sees them (RLS hides hidden ones). */
export async function getActiveListingsOf(
  profileId: string,
): Promise<ListingDetail[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_listings")
    .select(PUBLIC_DETAIL)
    .eq("owner_profile_id", profileId)
    .eq("status", "active")
    .order("published_at", { ascending: false });
  if (error) throw new Error(`service_listings failed: ${error.code}`);
  return ((data ?? []) as unknown as DetailRow[]).map(toDetail);
}

/** Usable categories with their usable skills, for the listing form. */
export async function getCategoriesWithSkills(): Promise<CategoryWithSkills[]> {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name_id, sort_order, skills(id, name_id, sort_order)")
    .order("sort_order");
  if (error) throw new Error(`categories failed: ${error.code}`);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name_id,
    skills: [...c.skills]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((s) => ({ id: s.id, name: s.name_id })),
  }));
}

/** The configured listing limit (app_config, readable by signed-in users). */
export async function getListingLimit(): Promise<number> {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_config")
    .select("value")
    .eq("key", "listing_max_per_worker")
    .maybeSingle();
  const value = Number(data?.value);
  return Number.isSafeInteger(value) && value > 0 ? value : 20;
}
