import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, MapPin, ArrowRight } from "lucide-react";
import { HeroSection } from "@/components/hovedside/hero-section";
import { SectionWrapper } from "@/components/hovedside/section-wrapper";
import {
  formatWebsiteEventDate,
  formatWebsiteEventMonth,
  getWebsiteEventDescription,
  listWebsiteEvents,
  resolveWebsiteEventHref,
  splitWebsiteEvents,
} from "@/lib/hovedside/public-events";
import { SITE_IMAGES } from "@/lib/hovedside/site-images";

export const metadata: Metadata = {
  title: "Events",
  description: "Upcoming and past events organized by Oslo Student Hub.",
};

const CURATED_PAST_EVENTS = [
  {
    slug: "naeringslivsdagen-2025",
    name: "Næringslivsdagen 2025",
    dateLabel: "2025",
  },
  {
    slug: "hackaton-by-osh",
    name: "Hackaton by Oslo Student Hub, with NITO, SFR OsloMet, Insj Oslo, Telenor and Schenider Electric",
    dateLabel: "Previous event",
  },
  {
    slug: "she2025",
    name: "SHE2025",
    dateLabel: "2025",
  },
];

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const events = await listWebsiteEvents();
  const { upcoming, past } = splitWebsiteEvents(events);
  const visiblePast = [
    ...past,
    ...CURATED_PAST_EVENTS.filter(
      (curatedEvent) =>
        !past.some(
          (event) =>
            event.slug === curatedEvent.slug ||
            event.name.toLowerCase() === curatedEvent.name.toLowerCase(),
        ),
    ),
  ];

  return (
    <>
      <HeroSection
        title="Events"
        subtitle="Discover exciting student events and conferences. Join us to network, learn, and have fun."
        backgroundImageSrc={SITE_IMAGES.homeHero.src}
        backgroundImageAlt={SITE_IMAGES.homeHero.alt}
        backgroundImagePosition="center"
      />

      <div className="h-2 bg-gradient-to-r from-secondary via-pink to-purple" />

      {/* ── Upcoming ─────────────────────────────────────────── */}
      <SectionWrapper>
        <h2 className="mb-8 text-2xl font-bold text-primary">
          Published Events
        </h2>
        <p className="mb-6 text-ink/80">Upcoming events from Oslo Student Hub.</p>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-primary/5">
            <p className="text-sm text-ink/70">
              No upcoming events are published right now.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {upcoming.map((event) => (
            <div
              key={event.name}
              id={event.slug}
              className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-primary/5 transition hover:-translate-y-0.5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-purple">
                {formatWebsiteEventMonth(event.starts_at, event.timing_label)}
              </p>
              <h3 className="mt-2 text-xl font-bold text-primary">
                {event.name}
              </h3>
              <div className="mt-3 flex items-center gap-2 text-sm text-ink/60">
                <MapPin size={14} />
                {event.location ?? "Location to be confirmed"}
              </div>
              {event.starts_at ? <p className="mt-2 text-xs font-semibold text-ink/75">
                {formatWebsiteEventDate(event.starts_at, event.timing_label)}
              </p> : null}
              <p className="mt-3 text-sm text-ink/70">
                {getWebsiteEventDescription(event)}
              </p>
              <Link
                href={resolveWebsiteEventHref(event)}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline underline-offset-4 hover:text-purple"
              >
                Learn more <ArrowRight size={14} />
              </Link>
            </div>
            ))}
          </div>
        )}
      </SectionWrapper>

      {/* ── Past events ──────────────────────────────────────── */}
      <SectionWrapper bg="mist">
        <h2 className="mb-8 text-2xl font-bold text-primary">Past Events</h2>
        {visiblePast.length === 0 ? (
          <div className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-primary/5">
            <p className="text-sm text-ink/70">
              Past events will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {visiblePast.map((event) => (
            <div
              key={event.name}
              id={event.slug ?? undefined}
              className="flex items-center gap-4 rounded-xl bg-surface px-5 py-4 ring-1 ring-primary/5"
            >
              <CalendarDays size={20} className="shrink-0 text-purple/60" />
              <div>
                <p className="text-sm font-semibold text-primary">
                  {event.name}
                </p>
                <p className="text-xs text-ink/75">
                  {"starts_at" in event ? formatWebsiteEventDate(event.starts_at, event.timing_label) : event.dateLabel}
                </p>
              </div>
            </div>
            ))}
          </div>
        )}
      </SectionWrapper>
    </>
  );
}
