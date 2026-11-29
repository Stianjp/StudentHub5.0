import { RegistrationForm } from "@/components/event/registration-form";
import { getEvent, getEventCompanies } from "@/lib/events";
import { SectionHeader } from "@/components/ui/section-header";

type PageProps = {
  params: Promise<{ eventId: string }>;
};

export const revalidate = 300;

export default async function EventKioskPage({ params }: PageProps) {
  const { eventId } = await params;
  const [event, registrations] = await Promise.all([getEvent(eventId), getEventCompanies(eventId)]);

  if (event.student_registration_open === false) return <section className="p-6"><h1 className="text-2xl font-bold">{event.name}</h1><p>Student registration opens later.</p></section>;

  const companies = registrations.map((registration) => ({
    id: registration.company_id,
    name: registration.company.name,
    category_tags: (registration as { category_tags?: string[] | null }).category_tags ?? [],
  }));

  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        eyebrow="Kiosk"
        title={`${event.name} – kiosk`}
        description="Rask registrering for flere bedrifter. Ingen innlogging kreves."
      />
      <RegistrationForm eventId={eventId} companies={companies} mode="kiosk" />
    </div>
  );
}
