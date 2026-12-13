import Link from "next/link";
import { requireRole } from "@/lib/auth";
import {
  getCompanyRegistrations,
  getOrCreateCompanyForUser,
  getCompanyAttendeeTicketAllowance,
} from "@/lib/company";
import { PartnerTickets } from "@/components/company/partner-tickets";
export const metadata = { title: "Bedriftsbilletter | Oslo Student Hub" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const user = await requireRole("company");
  const company = await getOrCreateCompanyForUser(user.id);
  if (!company) return <p>Godkjent bedriftstilgang kreves.</p>;
  const registrations = await getCompanyRegistrations(company.id);
  const { eventId } = await searchParams;
  const selected =
    registrations.find((r) => r.event_id === eventId) ?? registrations[0];
  return (
    <div className="grid gap-5">
      <h1 className="text-3xl font-bold">Bedriftsbilletter</h1>
      <nav aria-label="Arrangement" className="flex flex-wrap gap-4">
        {registrations.map((r) => (
          <Link
            className="underline"
            key={r.id}
            href={`/company/tickets?eventId=${r.event_id}`}
          >
            {r.event.name}
          </Link>
        ))}
      </nav>
      {selected ? (
        <>
          <h2>
            {selected.event.name} · Godkjent kvote:{" "}
            {getCompanyAttendeeTicketAllowance(selected)}
          </h2>
          <PartnerTickets
            key={selected.event_id}
            companyId={company.id}
            eventId={selected.event_id}
          />
        </>
      ) : (
        <p>Ingen arrangementer ennå.</p>
      )}
    </div>
  );
}
