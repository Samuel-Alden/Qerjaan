"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { getDictionary, interpolate } from "@/lib/i18n";

const t = getDictionary().matching;

/**
 * Pages already-rendered items in the browser, so paging through the results
 * does not run (and rate-limit) the search again (security review M-1).
 */
export function PagedList({
  items,
  pageSize,
  label,
}: {
  items: ReactNode[];
  pageSize: number;
  label: string;
}) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const shown = items.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="grid gap-4">
      <ol className="grid gap-3" aria-label={label}>
        {shown}
      </ol>
      {pages > 1 ? (
        <nav className="flex items-center justify-between gap-3 text-sm">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {t.previous}
          </Button>
          <span aria-live="polite">{interpolate(t.page, { page, pages })}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page === pages}
            onClick={() => setPage((p) => p + 1)}
          >
            {t.next}
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
