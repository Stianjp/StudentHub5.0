import { formatEventTiming } from "@/lib/event-dates";
import { SC27_TIMING, SC27_SLUG } from "@/lib/student-connect-2027";
import type { Metadata } from "next";
import Link from "next/link";
import { PartnerInquiryForm } from "@/components/hovedside/partner-inquiry-form";
import { HeroSection } from "@/components/hovedside/hero-section";
import { PartnerLogoCarousel } from "@/components/hovedside/partner-logo-carousel";
import { SectionWrapper } from "@/components/hovedside/section-wrapper";
import { StatsBanner } from "@/components/hovedside/stats-banner";
import { getPartnerLogoItems } from "@/lib/hovedside/partner-logos";
import {
  formatWebsiteEventMonth,
  getWebsiteEventDescription,
  listWebsiteEvents,
  resolveWebsiteEventHref,
  splitWebsiteEvents,
} from "@/lib/hovedside/public-events";
import { SITE_IMAGES } from "@/lib/hovedside/site-images";
import { StudentConnectInterestForm } from "@/components/student-connect-interest-form";

const COMPANY_REGISTRATION_URL = "https://eventregister.oslostudenthub.no/";

type PastEvent = {
  title: string;
  description: string;
  href?: string;
};

const PAST_EVENTS: PastEvent[] = [
  {
    title: "Student Connect 2026",
    description: "Our 2026 career fair bringing students, Young Professionals and companies together for stands, presentations and conversations.",
    href: "/studentconnect2026",
  },
  {
    title: "Næringslivsdagen 2025",
    description: "A career-focused event bringing students and companies together for conversations, exposure, and recruitment.",
  },
  {
    title: "Hackaton by Oslo Student Hub",
    description: "With NITO, SFR OsloMet, Insj Oslo, Telenor and Schenider Electric.",
  },
  {
    title: "SHE2025",
    description: "A flagship community event focused on inspiration, networking, and visibility for future talent.",
  },
];

export const metadata: Metadata = {
  title: "Partners",
  description:
    "Meet technology students in Oslo. Partner with Oslo Student Hub for career events and recruitment.",
};

export const dynamic = "force-dynamic";

export default async function ForBedrifterPage() {
  const [events, partnerLogos] = await Promise.all([
    listWebsiteEvents(),
    getPartnerLogoItems(),
  ]);
  const { upcoming } = splitWebsiteEvents(events);
  const featuredEvents = upcoming.slice(0, 2);
  const sc27 = events.find(event => event.slug === SC27_SLUG);

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <HeroSection
        title="Meet technology students in Oslo!"
        subtitle="Partner with Oslo Student Hub to connect with the next generation of engineers, developers, and innovators."
        ctaLabel="Become a partner"
        ctaHref={COMPANY_REGISTRATION_URL}
        backgroundImageSrc={SITE_IMAGES.partnersHero.src}
        backgroundImageAlt={SITE_IMAGES.partnersHero.alt}
        backgroundImagePosition="center"
      />

      {/* ── Gradient stripe ──────────────────────────────────── */}
      <div className="h-2 bg-gradient-to-r from-secondary via-pink to-purple" />

      {sc27 ? <SectionWrapper>
        <div className="mx-auto max-w-2xl rounded-[28px] bg-mist/40 p-6 ring-1 ring-primary/10 md:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-secondary">Sneak peek</p>
          <h2 className="mt-2 text-3xl font-bold text-primary">Student Connect 2027</h2>
          <p className="mt-3 font-semibold text-primary">{formatEventTiming(sc27?.starts_at, sc27?.timing_label ?? SC27_TIMING)} · {sc27?.location || "Location to be announced"}</p>
          <p className="mt-3 text-sm text-ink/70">Get contacted when registration opens.</p>
          <StudentConnectInterestForm />
          <Link href="/studentconnect2027" className="mt-5 inline-block font-semibold text-primary underline underline-offset-4">Explore Student Connect 2027</Link>
        </div>
      </SectionWrapper> : null}

      {/* ── Contact form ────────────────────────────────────── */}
      <SectionWrapper>
        <div className="mx-auto max-w-2xl">
          <h2 className="text-center text-2xl font-bold text-primary md:text-3xl">
            Do you want to have an event with us?
          </h2>
          <PartnerInquiryForm />
        </div>
      </SectionWrapper>

      {/* ── Upcoming events ──────────────────────────────────── */}
      <SectionWrapper bg="primary">
        {featuredEvents.length === 0 ? (
          <div className="rounded-2xl bg-white/5 p-8 ring-1 ring-white/10">
            <p className="text-sm text-mist/70">
              No upcoming event.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {featuredEvents.map((event) => (
              <div
                key={event.id}
                className="rounded-2xl bg-white/5 p-8 ring-1 ring-white/10"
              >
                <p className="text-sm font-bold uppercase tracking-wider text-secondary">
                  {formatWebsiteEventMonth(event.starts_at, event.timing_label)}
                </p>
                <h3 className="mt-2 text-2xl font-bold text-surface">
                  {event.name}
                </h3>
                <p className="mt-2 text-sm text-mist/60">
                  {getWebsiteEventDescription(event)}
                </p>
                <Link
                  href={resolveWebsiteEventHref(event)}
                  className="mt-2 inline-block text-sm text-secondary hover:underline"
                >
                  See info here &rarr;
                </Link>
              </div>
            ))}
          </div>
        )}
      </SectionWrapper>

      <SectionWrapper>
        <h2 className="mb-2 text-center text-2xl font-bold text-primary">
          Past events
        </h2>
        <p className="mx-auto mb-8 max-w-2xl text-center text-sm text-ink/60">
          A selection of previous events delivered together with students, partners, and industry.
        </p>
        <div className="grid gap-5 md:grid-cols-3">
          {PAST_EVENTS.map((event) => {
            const content = (
              <>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-secondary">
                  Past event
                </p>
                <h3 className="mt-3 text-xl font-bold text-primary">{event.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ink/70">{event.description}</p>
                {event.href ? (
                  <p className="mt-4 text-sm font-bold text-primary underline underline-offset-4">
                    View event page
                  </p>
                ) : null}
              </>
            );

            if (event.href) {
              return (
                <Link
                  key={event.title}
                  href={event.href}
                  className="block rounded-[28px] bg-mist/40 p-6 shadow-[0_18px_44px_rgba(20,2,73,0.08)] ring-1 ring-primary/6 transition hover:-translate-y-0.5 hover:ring-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  {content}
                </Link>
              );
            }

            return (
              <div
                key={event.title}
                className="rounded-[28px] bg-mist/40 p-6 shadow-[0_18px_44px_rgba(20,2,73,0.08)] ring-1 ring-primary/6"
              >
                {content}
              </div>
            );
          })}
        </div>
      </SectionWrapper>

      {/* ── Stats ────────────────────────────────────────────── */}
      <StatsBanner
        headline="There are more than 80,000 students in Oslo."
        stats={[
          { value: "22,000", label: "Students at OsloMet" },
          { value: "26,000", label: "Students at UiO" },
          { value: "18,000", label: "Students at Høyskolen Kristiania" },
          { value: "80,000+", label: "Total students in Oslo" },
        ]}
      />

      {/* ── Partners carousel ────────────────────────────────── */}
      <SectionWrapper bg="primary">
        <h2 className="mb-2 text-center text-2xl font-bold text-surface">
          Previous partners
        </h2>
        <p className="mx-auto mb-8 max-w-xl text-center text-sm text-mist/60">
          Logos from companies and organizations Oslo Student Hub has collaborated with.
        </p>
        <PartnerLogoCarousel items={partnerLogos} />
      </SectionWrapper>

      {/* ── Gradient stripe ──────────────────────────────────── */}
      <div className="h-2 bg-gradient-to-r from-secondary via-pink to-purple" />
    </>
  );
}
