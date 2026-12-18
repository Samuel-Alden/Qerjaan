import { getDictionary } from "@/lib/i18n";
import type { WorkerSettings } from "../queries";

/** Public availability and kinds of work (SK-07). */
export function WorkerStatus({ settings }: { settings: WorkerSettings }) {
  const t = getDictionary().workers.public;
  const modes = [
    settings.acceptsPhysical ? t.physical : null,
    settings.acceptsRemote ? t.remote : null,
  ].filter(Boolean);
  return (
    <section className="grid gap-2" aria-labelledby="worker-status">
      <h2 id="worker-status" className="text-lg font-semibold">
        {t.title}
      </h2>
      <p className="text-sm">
        <span className="font-medium">
          {settings.isAvailable ? t.available : t.unavailable}
        </span>
        {settings.isAvailable && modes.length > 0
          ? ` · ${modes.join(", ")}`
          : null}
      </p>
    </section>
  );
}
