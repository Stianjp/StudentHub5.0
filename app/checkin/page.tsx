import { formatEventTiming } from "@/lib/event-dates";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { listAllEvents } from "@/lib/events";

// Supabase is not reachable from Vercel's prerender worker. Keep this route at
// request time so a transient build-time outage cannot block deployments.
export const dynamic = "force-dynamic";

export default async function CheckinHomePage() {
  const typedEvents = await listAllEvents();

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="Check-in"
        title="Velg arrangement"
        description="Velg eventet dere skal sjekke inn til."
      />
      <Card className="flex flex-col gap-3">
        {typedEvents.length === 0 ? (
          <p className="text-sm text-ink/70">Ingen events tilgjengelig.</p>
        ) : (
          <ul className="grid gap-2 text-sm text-ink/80">
            {typedEvents.map((event) => (
              <li key={event.id} className="flex items-center justify-between rounded-xl bg-primary/5 px-3 py-2">
                <div>
                  <p className="font-semibold text-primary">{event.name}</p>
                  <p className="text-xs text-ink/60">
                    {formatEventTiming(event.starts_at)} – {formatEventTiming(event.ends_at)}
                  </p>
                </div>
                <Link className="button-link text-xs" href={`/checkin/${event.id}`}>
                  Åpne
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
