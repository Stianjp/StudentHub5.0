import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { HeroSection } from "@/components/hovedside/hero-section";
import { SectionWrapper } from "@/components/hovedside/section-wrapper";
import { StudentConnectInterestForm } from "@/components/student-connect-interest-form";
import { StudentConnect2027Program } from "@/components/student-connect-2027-program";
import {
  SC27_IMAGE,
  SC27_REGISTER_URL,
  SC27_SLUG,
  SC27_TIMING,
} from "@/lib/student-connect-2027";
import { createPublicSupabaseClient } from "@/lib/supabase/public";
import { formatEventTiming, isCampaignOpen } from "@/lib/event-dates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Student Connect 2027",
  description:
    "Meet students and industry at Student Connect 2027. Explore the career marathon, case pitches and opportunities to meet students and industry.",
};

export default async function StudentConnect2027Page() {
  const { data: event, error } = await createPublicSupabaseClient()
    .from("events")
    .select("id,starts_at,timing_label,location,student_registration_open")
    .eq("slug", SC27_SLUG)
    .eq("is_active", true)
    .eq("website_published", true)
    .maybeSingle();
  if (error) throw error;
  if (!event) notFound();
  const { data: campaign } = await createPublicSupabaseClient()
    .from("event_registration_campaigns")
    .select("is_published,opens_at,closes_at")
    .eq("event_id", event.id)
    .eq("slug", SC27_SLUG)
    .maybeSingle();
  const open = campaign ? isCampaignOpen(campaign) : false;
  return (
    <>
      <HeroSection
        title="Student Connect 2027"
        subtitle="Real conversations. New perspectives. Your next opportunity."
        backgroundImageSrc={SC27_IMAGE}
        backgroundImageAlt="Student Connect 2027"
        ctaLabel={open ? "Register your company" : "Explore company packages"}
        ctaHref={SC27_REGISTER_URL}
      />
      <SectionWrapper>
        <div className="mx-auto max-w-3xl space-y-5">
          <p className="text-xl font-bold text-primary">
            {formatEventTiming(
              event.starts_at,
              event.timing_label ?? SC27_TIMING,
            )}
          </p>
          <p className="text-base text-ink">
            {event.location || "Location to be announced"}
          </p>
          <h2 className="text-3xl font-bold text-primary">
            Where students and industry meet
          </h2>
          <p className="leading-relaxed text-ink">
            Meet the next generation of engineers, technologists and innovators.
            Student Connect brings students and companies together for
            conversations about careers, collaboration and the projects shaping
            our future.
          </p>
          <p className="leading-relaxed text-ink">
            {!event.starts_at || !event.location
              ? "Exact dates, venue and programme details will follow. "
              : "Programme details will follow. "}
            {open
              ? "Company registration is open. "
              : "Company registration opens later. "}
            {!event.student_registration_open
              ? "Student registration opens later."
              : ""}
          </p>
        </div>
      </SectionWrapper>
      <SectionWrapper bg="mist">
        <StudentConnect2027Program />
      </SectionWrapper>
      {!open ? (
        <SectionWrapper>
          <section
            id="interest"
            className="mx-auto max-w-3xl rounded-3xl border border-primary/15 bg-white p-6 md:p-8"
          >
            <h2 className="text-2xl font-bold text-primary">
              Get contacted when company registration opens
            </h2>
            <p className="mt-3 text-ink">
              Leave your company details to receive an email when registration
              opens. This is an expression of interest, not a booking.
            </p>
            <StudentConnectInterestForm />
            <Link
              className="mt-6 inline-block font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4"
              href={SC27_REGISTER_URL}
            >
              Explore company packages and participation options
            </Link>
          </section>
        </SectionWrapper>
      ) : (
        <SectionWrapper>
          <Link
            href={SC27_REGISTER_URL}
            className="font-bold text-primary underline underline-offset-4"
          >
            Register your company for Student Connect 2027
          </Link>
        </SectionWrapper>
      )}
    </>
  );
}
