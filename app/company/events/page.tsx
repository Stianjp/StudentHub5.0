import { formatEventTiming } from "@/lib/event-dates";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils";
import { requireRole } from "@/lib/auth";
import {
  getCompanyAttendeeTicketAllowance,
  getCompanyAttendeeTicketLimit,
  getCompanyRegistrations,
  getOrCreateCompanyForUser,
} from "@/lib/company";
import { listActiveEvents } from "@/lib/events";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { updateCompanyEventGoals } from "@/app/company/actions";

const STUDENT_CONNECT_CHECKIN_URL =
  "https://event.checkin.no/228140/student-connect-2026";

function packageVariant(pkg: string) {
  if (pkg === "platinum") return "success" as const;
  if (pkg === "gold") return "info" as const;
  if (pkg === "silver") return "warning" as const;
  return "default" as const;
}

function packageLabel(pkg: string) {
  if (pkg === "standard") return "Standard";
  if (pkg === "silver") return "Sølv";
  if (pkg === "gold") return "Gull";
  if (pkg === "platinum") return "Platinum";
  return pkg;
}

function standLevelLabel(standType: string | null | undefined, packageTier: string) {
  const normalized = standType?.trim().toLowerCase();
  if (!normalized) return packageLabel(packageTier);
  if (normalized === "standard") return "Standard";
  if (normalized === "silver" || normalized === "sølv") return "Sølv";
  if (normalized === "gold" || normalized === "gull") return "Gull";
  if (normalized === "platinum") return "Platinum";
  if (normalized === "premium") return packageLabel(packageTier);
  return packageLabel(packageTier);
}

function isExternalHttpUrl(value: string | null | undefined) {
  if (!value) return false;
  return /^https?:\/\//i.test(value.trim());
}

export default async function CompanyEventsPage() {
  const profile = await requireRole("company");
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("User not found");

  const company = await getOrCreateCompanyForUser(profile.id, user.email);
  const companyId = company?.id;
  if (!company || !companyId) {
    return (
      <Card className="border border-warning/30 bg-warning/10 text-sm text-ink/90">
        Bedriftskontoen din er ikke godkjent ennå. En admin må godkjenne tilgang før du kan se events.
      </Card>
    );
  }
  const [registrations, events] = await Promise.all([
    getCompanyRegistrations(companyId),
    listActiveEvents(),
  ]);

  const registeredEventIds = new Set(registrations.map((reg) => reg.event_id));
  const openEvents = events.filter((event) => event.slug !== "student-connect-2027" && !registeredEventIds.has(event.id));

  const goalOptions = [
    "Bygge employer branding",
    "Samle leads",
    "Promotere graduate-program",
    "Rekruttere til sommerjobb",
    "Få innsikt i studieretninger",
    "Booke intervjuer",
  ];
  const kpiOptions = [
    "Antall standbesøk",
    "Antall leads",
    "Konvertering (besøk -> lead)",
    "Topp studieretninger",
    "Besøk per tidspunkt",
  ];

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        eyebrow="Events"
        title="Dine event-deltakelser"
        description="Pakke og eventuell ekstra tilgang til Leads/ROI styres av OSH-admin per event."
        tone="light"
        actions={
          <Link
            className={cn(
              "inline-flex items-center justify-center rounded-xl bg-secondary px-4 py-2 text-sm font-semibold text-primary transition hover:bg-secondary/90",
            )}
            href="/company"
          >
            Meld på nytt event
          </Link>
        }
      />

      <Card className="flex flex-col gap-4">
        <h3 className="text-lg font-bold text-primary">Registrerte events</h3>
        {registrations.length === 0 ? (
          <p className="text-sm text-ink/70">Ingen påmeldinger enda.</p>
        ) : (
          <div className="grid gap-3">
            {registrations.map((registration) => {
              const packageLimit = registration.ordered_attendee_tickets ?? getCompanyAttendeeTicketLimit(registration.package);
              const extraAttendeeTickets = Math.max(registration.extra_attendee_tickets ?? 0, 0);
              const attendeeLimit = getCompanyAttendeeTicketAllowance(registration);
              const employeeRegistrationUrl =
                registration.event.slug === "student-connect-2026"
                  ? STUDENT_CONNECT_CHECKIN_URL
                  : isExternalHttpUrl(registration.event.registration_form_url)
                    ? registration.event.registration_form_url
                    : null;
              const standLevel = registration.registration_package_name ?? standLevelLabel(registration.stand_type, registration.package);
              const hasIncludedPremiumAccess =
                registration.package === "gold" || registration.package === "platinum";
              const hasExtraRoiAccess = !hasIncludedPremiumAccess && Boolean(registration.can_view_roi);
              const hasExtraLeadAccess = !hasIncludedPremiumAccess && Boolean(registration.can_view_leads);

              return (
                <div key={registration.id} className="rounded-xl border border-primary/10 bg-primary/5 p-4">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="text-base font-semibold text-primary">{registration.event.name}</p>
                      <p className="text-xs text-ink/70">
                        {formatEventTiming(registration.event.starts_at)} -{" "}
                        {formatEventTiming(registration.event.ends_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={packageVariant(registration.package)}>
                        {registration.registration_package_name ?? packageLabel(registration.package)}
                      </Badge>
                      <Badge variant="default">Standnivå: {standLevel}</Badge>
                      {hasExtraRoiAccess ? <Badge variant="info">Ekstra ROI</Badge> : null}
                      {hasExtraLeadAccess ? <Badge variant="info">Ekstra Leads</Badge> : null}
                      {isExternalHttpUrl(registration.event.registration_form_url) ? (
                        <a
                          className="button-link text-xs"
                          href={registration.event.registration_form_url ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Meld deg på her
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 text-xs text-surface/80 md:grid-cols-2">
                    <div>
                      <p className="font-semibold text-primary">Mål</p>
                      <p>{registration.goals.join(", ") || "Ikke satt"}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-primary">KPI-er</p>
                      <p>{registration.kpis.join(", ") || "Ikke satt"}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-primary">Tilgang</p>
                      <p>
                        {hasIncludedPremiumAccess
                          ? "Leads og ROI er inkludert i pakken."
                          : hasExtraRoiAccess || hasExtraLeadAccess
                            ? [
                                hasExtraLeadAccess ? "Leads" : null,
                                hasExtraRoiAccess ? "ROI" : null,
                              ]
                                .filter(Boolean)
                                .join(" og ") + " er aktivert som tillegg."
                            : "Kun Gull og Platinum har Leads/ROI inkludert. OSH-admin kan aktivere tillegg."}
                      </p>
                    </div>
                  </div>

                  <form action={updateCompanyEventGoals} className="mt-4 grid gap-3">
                    <input type="hidden" name="eventId" value={registration.event_id} />
                    <fieldset className="grid gap-2">
                      <legend className="text-sm font-semibold text-primary">Sett mål</legend>
                      <div className="grid gap-2 md:grid-cols-2">
                        {goalOptions.map((option) => (
                          <label
                            key={option}
                            className="company-light-surface flex items-center gap-2 rounded-xl border border-primary/10 bg-surface px-3 py-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              name="goals"
                              value={option}
                              defaultChecked={registration.goals.includes(option)}
                              className="h-4 w-4 rounded border-primary/30 text-primary focus:ring-primary"
                            />
                            {option}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="grid gap-2">
                      <legend className="text-sm font-semibold text-primary">Velg KPI-er</legend>
                      <div className="grid gap-2 md:grid-cols-2">
                        {kpiOptions.map((option) => (
                          <label
                            key={option}
                            className="company-light-surface flex items-center gap-2 rounded-xl border border-primary/10 bg-surface px-3 py-2 text-sm"
                          >
                            <input
                              type="checkbox"
                              name="kpis"
                              value={option}
                              defaultChecked={registration.kpis.includes(option)}
                              className="h-4 w-4 rounded border-primary/30 text-primary focus:ring-primary"
                            />
                            {option}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <Button type="submit" variant="secondary">
                      Lagre mål og KPI
                    </Button>
                  </form>

                  <div className="company-light-surface mt-4 rounded-2xl border border-primary/10 bg-surface p-4">
                    <h4 className="text-sm font-semibold text-primary">Ansattbilletter</h4>
                    <p className="mt-1 text-sm text-ink/80">
                      Bedriften har per nå <strong className="text-primary">{attendeeLimit} billetter</strong> til ansatte.
                    </p>
                    {extraAttendeeTickets > 0 ? (
                      <p className="mt-1 text-xs text-ink/70">
                        Pakken inkluderer {packageLimit} billetter, med {extraAttendeeTickets} ekstra.
                      </p>
                    ) : null}
                    <p className="mt-3 text-sm text-ink/80">
                      Påmelding av ansatte gjøres i Checkin.
                    </p>
                    {employeeRegistrationUrl ? (
                      <a
                        className="button-link mt-3 inline-flex text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
                        href={employeeRegistrationUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Meld på ansatte i Checkin
                        <span className="sr-only"> (åpnes i en ny fane)</span>
                      </a>
                    ) : null}
                    <div className="mt-4 space-y-2 border-t border-primary/10 pt-4 text-xs leading-relaxed text-ink/70">
                      <p>
                        Ønsker dere flere billetter, ta kontakt med{" "}
                        <a className="font-semibold text-primary underline underline-offset-2" href="mailto:stian@oslostudenthub.no">
                          stian@oslostudenthub.no
                        </a>
                        .
                      </p>
                      <p>
                        Ekstra billetter til ansatte koster 1 000 kr eks. mva. og vil bli etterfakturert.
                      </p>
                      <p>Vennligst oppgi eventuelt ordrenummer ved bestilling av flere billetter.</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-4">
        <h3 className="text-lg font-bold text-primary">Åpne events</h3>
        {openEvents.length === 0 ? (
          <p className="text-sm text-ink/70">Du er allerede registrert på alle aktive events.</p>
        ) : (
          <div className="grid gap-3 text-sm text-ink/80">
            <p>
              Påmelding håndteres av OSH-teamet. Ta kontakt på e-post dersom dere ønsker å delta.
            </p>
            <ul className="grid gap-2">
              {openEvents.map((event) => (
                <li key={event.id} className="company-light-surface rounded-xl border border-primary/10 bg-surface p-4">
                  <p className="font-semibold text-primary">{event.name}</p>
                  <p className="text-xs">{event.location ?? "Lokasjon kommer"}</p>
                  {isExternalHttpUrl(event.registration_form_url) ? (
                    <a
                      className="button-link mt-3 text-xs"
                      href={event.registration_form_url ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Meld deg på her
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
