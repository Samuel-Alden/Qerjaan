"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { getDictionary } from "@/lib/i18n";
import {
  changeListingStatus,
  duplicateListing,
  type ListingActionState,
} from "../actions";
import type { ListingStatus } from "../schemas";

const t = getDictionary().listings.actions;
const initial: ListingActionState = { status: "idle" };

function StatusButton({
  listingId,
  status,
  label,
  confirmText,
  variant = "outline",
  action,
  pending,
}: {
  listingId: string;
  status: ListingStatus;
  label: string;
  confirmText?: string;
  variant?: "outline" | "default";
  action: (formData: FormData) => void;
  pending: boolean;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="listingId" value={listingId} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {label}
      </Button>
    </form>
  );
}

/** The actions available for one listing in its current status. */
export function ListingActions({
  listingId,
  status,
  title,
}: {
  listingId: string;
  status: ListingStatus;
  title: string;
}) {
  const [state, change, changing] = useActionState(
    changeListingStatus,
    initial,
  );
  const [dupState, duplicate, duplicating] = useActionState(
    duplicateListing,
    initial,
  );
  const pending = changing || duplicating;
  const message = state.message ?? dupState.message;

  return (
    <div className="grid gap-2">
      <FormMessage
        status={dupState.status === "error" ? "error" : state.status}
        message={message}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label={title}>
        {status === "draft" || status === "paused" ? (
          <StatusButton
            listingId={listingId}
            status="active"
            label={status === "draft" ? t.publish : t.resume}
            variant="default"
            action={change}
            pending={pending}
          />
        ) : null}
        {status === "active" ? (
          <StatusButton
            listingId={listingId}
            status="paused"
            label={t.pause}
            action={change}
            pending={pending}
          />
        ) : null}
        {status !== "archived" ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/dashboard/listings/${listingId}/edit`}>{t.edit}</Link>
          </Button>
        ) : null}
        {status === "active" ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/listings/${listingId}`}>{t.view}</Link>
          </Button>
        ) : null}
        <form action={duplicate}>
          <input type="hidden" name="listingId" value={listingId} />
          <Button type="submit" size="sm" variant="outline" disabled={pending}>
            {t.duplicate}
          </Button>
        </form>
        {status !== "archived" ? (
          <StatusButton
            listingId={listingId}
            status="archived"
            label={t.archive}
            confirmText={t.archiveConfirm}
            action={change}
            pending={pending}
          />
        ) : null}
      </div>
    </div>
  );
}
