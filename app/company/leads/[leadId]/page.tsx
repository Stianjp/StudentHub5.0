import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth";
import {
  getCompanyRegistrations,
  getOrCreateCompanyForUser,
  hasLeadDetailsAccessForRegistration,
} from "@/lib/company";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

type LeadPageProps = {
  params: Promise<{ leadId: string }>;
};

export default async function CompanyLeadPage({ params }: LeadPageProps) {
  const { leadId } = await params;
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
        Bedriftskontoen din er ikke godkjent ennå. En admin må godkjenne tilgang før du kan se lead-detaljer.
      </Card>
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: leadRow, error: leadError } = await admin
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .eq("company_id", companyId)
    .maybeSingle();

  if (leadError) throw leadError;
  if (!leadRow) {
    return (
      <Card className="text-sm text-ink/80">
        Lead ikke funnet.
      </Card>
    );
  }

  const registrations = await getCompanyRegistrations(companyId);
  const leadRegistration = leadRow.event_id
    ? registrations.find((registration) => registration.event_id === leadRow.event_id)
    : null;
  const hasDetailedLeadAccess = leadRegistration
    ? hasLeadDetailsAccessForRegistration(leadRegistration)
    : !leadRow.event_id && registrations.some((registration) => registration.catalog_version !== 2 && hasLeadDetailsAccessForRegistration(registration));

  if (!hasDetailedLeadAccess) {
    return (
      <Card className="border border-warning/30 bg-warning/10 text-sm text-ink/90">
        Denne pakken har ikke tilgang til lead-detaljer. Standard/Sølv kan kun se antall og anonymisert innsikt på leads.
      </Card>
    );
  }

  const { data: consent } = await admin
    .from("consents")
    .select("*")
    .eq("company_id", companyId)
    .eq("student_id", leadRow.student_id)
    .eq("event_id", leadRow.event_id ?? "00000000-0000-0000-0000-000000000000")
    .maybeSingle();

  if (leadRegistration?.catalog_version === 2 && !consent?.consent) {
    return <Card>Studenten har ikke samtykket til kontakt for dette arrangementet.</Card>;
  }

  const [{ data: student }, { data: event }] = await Promise.all([
    leadRow.student_id
      ? admin.from("students").select("*").eq("id", leadRow.student_id).maybeSingle()
      : Promise.resolve({ data: null }),
    leadRow.event_id
      ? admin.from("events").select("id, name").eq("id", leadRow.event_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const level = leadRow.study_level ?? student?.study_level ?? "";
  const year = leadRow.study_year ? `${leadRow.study_year}. år` : "";

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        eyebrow="Lead"
        title={student?.full_name ?? "Ukjent student"}
        description={event?.name ? `Event: ${event.name}` : "Uten event"}
        actions={
          <Link
            className="inline-flex items-center justify-center rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-semibold text-primary transition hover:border-secondary hover:bg-secondary/10 hover:text-secondary"
            href="/company/leads"
          >
            Tilbake til leads
          </Link>
        }
      />

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {consent?.consent ? <Badge variant="success">Samtykke</Badge> : <Badge variant="warning">Ingen samtykke</Badge>}
          {leadRow.source ? <Badge variant="default">{leadRow.source === "stand" ? "Stand" : "Studentportal"}</Badge> : null}
        </div>

        <div className="grid gap-4 text-sm text-surface/88 md:grid-cols-2">
          <div>
            <p className="font-semibold text-primary">Studieretning</p>
            <p>{leadRow.field_of_study ?? student?.study_program ?? "—"}</p>
          </div>
          <div>
            <p className="font-semibold text-primary">Nivå / år</p>
            <p>{[year, level].filter(Boolean).join(" ") || "—"}</p>
          </div>
          <div>
            <p className="font-semibold text-primary">Interesser</p>
            <p>{leadRow.interests?.length ? leadRow.interests.join(", ") : "—"}</p>
          </div>
          <div>
            <p className="font-semibold text-primary">Jobbønsker</p>
            <p>{leadRow.job_types?.length ? leadRow.job_types.join(", ") : "—"}</p>
          </div>
        </div>

        <div className="grid gap-3">
          <p className="text-sm font-semibold text-primary">Arbeidspreferanser</p>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-primary">
            {student?.work_style ? (
              <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">
                {student.work_style}
              </span>
            ) : null}
            {student?.social_profile ? (
              <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">
                {student.social_profile}
              </span>
            ) : null}
            {student?.team_size ? (
              <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1">
                {student.team_size}
              </span>
            ) : null}
            {!student?.work_style && !student?.social_profile && !student?.team_size ? (
              <span className="text-surface/72">Ingen preferanser registrert.</span>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 text-sm text-surface/88 md:grid-cols-2">
          <div>
            <p className="font-semibold text-primary">Kontaktinfo</p>
            {consent?.consent ? (
              <>
                <p>{student?.email ?? "—"}</p>
                <p className="text-xs text-surface/72">{student?.phone ?? ""}</p>
              </>
            ) : (
              <p className="text-xs text-surface/72">Skjult (ingen samtykke)</p>
            )}
          </div>
          <div>
            <p className="font-semibold text-primary">Om studenten</p>
            <p>{student?.about ?? "Ingen tekst lagt inn."}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
