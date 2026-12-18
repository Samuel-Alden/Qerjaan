"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/identity/queries";
import { getMyProfile } from "@/modules/profiles/queries";
import { knownListingErrorCode, listingErrorMessage } from "./messages";
import {
  LISTING_STATUSES,
  listingFormSchema,
  listingIdSchema,
  type ListingStatus,
} from "./schemas";

export type ListingFormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
};

type ErrorKey = keyof ReturnType<typeof getDictionary>["listings"]["errors"];

const errorMessage = listingErrorMessage;

async function requireProfileId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=%2Fdashboard%2Flistings");
  const profile = await getMyProfile();
  if (!profile) redirect("/onboarding");
  return profile.id;
}

function revalidate(profileId: string, listingId?: string) {
  revalidatePath("/dashboard/listings");
  revalidatePath(`/profiles/${profileId}`);
  if (listingId) revalidatePath(`/listings/${listingId}`);
}

/** Create or update a listing; `intent=publish` also publishes it. */
export async function saveListing(
  _prev: ListingFormState,
  formData: FormData,
): Promise<ListingFormState> {
  const profileId = await requireProfileId();
  const t = getDictionary().listings;

  const values: Record<string, string | string[]> = {};
  for (const [k, v] of formData.entries()) {
    if (typeof v !== "string" || k.startsWith("$ACTION")) continue;
    if (k === "skillIds")
      values.skillIds = [...((values.skillIds as string[]) ?? []), v];
    else values[k] = v;
  }

  const parsed = listingFormSchema.safeParse({
    listingId: values.listingId || undefined,
    categoryId: values.categoryId,
    title: values.title ?? "",
    description: values.description ?? "",
    deliveryMode: values.deliveryMode,
    priceType: values.priceType,
    price: values.price,
    leadTime: values.leadTime,
    skillIds: values.skillIds ?? [],
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      const key = issue.message as ErrorKey;
      fieldErrors[field] ??=
        t.errors[key] ?? getDictionary().auth.errors.generic;
    }
    return { status: "error", fieldErrors, values };
  }
  const d = parsed.data;

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_listing", {
    // Generated RPC types cannot express nullable arguments.
    p_listing_id: (d.listingId ?? null) as unknown as string,
    p_category_id: d.categoryId,
    p_title: d.title,
    p_description: d.description,
    p_delivery_mode: d.deliveryMode,
    p_price_type: d.priceType,
    p_price_idr: d.priceIdr as unknown as number,
    p_lead_time_text: d.leadTime as unknown as string,
    p_skill_ids: d.skillIds,
  });
  if (error || !id) {
    return { status: "error", message: errorMessage(error?.message), values };
  }

  let done = "saved";
  if (values.intent === "publish") {
    const { error: publishError } = await supabase.rpc("set_listing_status", {
      p_listing_id: id,
      p_status: "active",
    });
    if (publishError) {
      revalidate(profileId, id);
      // Saved as a draft, but not published: explain why on the edit page.
      // Only a known code travels in the URL; the page maps it to a message.
      redirect(
        `/dashboard/listings/${id}/edit?error=${knownListingErrorCode(publishError.message)}`,
      );
    }
    done = "published";
  }

  revalidate(profileId, id);
  redirect(`/dashboard/listings?done=${done}`);
}

export type ListingActionState = {
  status: "idle" | "error" | "success";
  message?: string;
};

/** Publish, pause, resume or archive one of the caller's listings. */
export async function changeListingStatus(
  _prev: ListingActionState,
  formData: FormData,
): Promise<ListingActionState> {
  const profileId = await requireProfileId();
  const t = getDictionary().listings.messages;
  const id = listingIdSchema.safeParse(formData.get("listingId"));
  const status = formData.get("status");
  if (!id.success || !LISTING_STATUSES.includes(status as ListingStatus)) {
    return { status: "error", message: errorMessage(undefined) };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_listing_status", {
    p_listing_id: id.data,
    p_status: status as ListingStatus,
  });
  if (error) return { status: "error", message: errorMessage(error.message) };

  revalidate(profileId, id.data);
  const done =
    status === "active"
      ? t.published
      : status === "paused"
        ? t.paused
        : t.archived;
  return { status: "success", message: done };
}

export async function duplicateListing(
  _prev: ListingActionState,
  formData: FormData,
): Promise<ListingActionState> {
  const profileId = await requireProfileId();
  const id = listingIdSchema.safeParse(formData.get("listingId"));
  if (!id.success) return { status: "error", message: errorMessage(undefined) };

  const supabase = await createClient();
  const { data: newId, error } = await supabase.rpc("duplicate_listing", {
    p_listing_id: id.data,
  });
  if (error || !newId)
    return { status: "error", message: errorMessage(error?.message) };

  revalidate(profileId);
  redirect(`/dashboard/listings/${newId}/edit`);
}
