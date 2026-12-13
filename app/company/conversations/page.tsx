import Link from "next/link";
import { requireRole } from "@/lib/auth";
import {
  getCompanyRegistrations,
  getOrCreateCompanyForUser,
} from "@/lib/company";
import { ConversationCounter } from "@/components/company/conversation-counter";
export const metadata = { title: "Standbesøk | Oslo Student Hub" };
export default async function ConversationsPage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const profile = await requireRole("company");
  const company = await getOrCreateCompanyForUser(profile.id);
  if (!company)
    return <p>Bedriftstilgangen må godkjennes før du kan registrere standbesøk.</p>;
  const registrations = await getCompanyRegistrations(company.id);
  const params = await searchParams;
  const selected =
    registrations.find((r) => r.event_id === params.eventId) ??
    registrations[0];
  return (
    <div className="grid gap-6">
      <h1 className="text-3xl font-bold">Standbesøk</h1>
      <p>{company.name}</p>
      <nav aria-label="Velg arrangement" className="flex flex-wrap gap-4">
        {registrations.map((r) => (
          <Link
            className="min-h-11 rounded-lg border p-3 underline"
            aria-current={r.id === selected?.id ? "page" : undefined}
            key={r.id}
            href={`/company/conversations?eventId=${r.event_id}`}
          >
            {r.event.name}
          </Link>
        ))}
      </nav>
      {selected ? (
        <>
          <h2 className="text-xl font-bold">{selected.event.name}</h2>
          <ConversationCounter
            key={`${profile.id}:${company.id}:${selected.event_id}`}
            userId={profile.id}
            companyId={company.id}
            eventId={selected.event_id}
          />
        </>
      ) : (
        <p>Ingen arrangementer er knyttet til bedriften ennå.</p>
      )}
    </div>
  );
}
