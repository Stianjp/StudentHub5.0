"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
type EventOption = {
  id: string;
  name: string;
  open: boolean;
  companies: { id: string; name: string }[];
  selected: string[];
};
type Ticket = {
  id: string;
  event_id: string;
  ticket_number: string;
  status: string;
  qr: string;
  event: {
    name: string;
    starts_at: string | null;
    location: string | null;
  } | null;
};
const btn =
  "min-h-12 rounded-xl bg-[#140249] px-5 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#140249] disabled:opacity-50";
export function PersonalTickets({ events }: { events: EventOption[] }) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function refresh() {
    const response = await fetch("/api/tickets", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setTickets(data.tickets);
  }
  useEffect(() => {
    void refresh().catch(() =>
      setMessage("Kunne ikke hente billettene. Last siden på nytt."),
    );
  }, []);
  async function act(payload: object) {
    const response = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }
  async function run(payload: object) {
    setBusy(true);
    try {
      await act(payload);
      await refresh();
      setMessage("Oppdatert.");
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Kunne ikke utføre handlingen.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-6 text-[#140249]">
      <p role="status" aria-live="polite">
        {message}
      </p>
      <section className="grid gap-4 rounded-2xl bg-white p-6">
        <h2 className="text-2xl font-bold">Mine billetter</h2>
        {tickets.length === 0 && <p>Du har ingen billetter ennå.</p>}
        {tickets.map((ticket) => (
          <article
            key={ticket.id}
            className="grid gap-3 border-b border-[#140249]/30 pb-5"
          >
            <h3 className="text-xl font-bold">
              {ticket.event?.name ?? "Arrangement"}
            </h3>
            <p>
              {ticket.event?.location} ·{" "}
              {ticket.event?.starts_at
                ? new Date(ticket.event.starts_at).toLocaleString("nb-NO", {
                    timeZone: "Europe/Oslo",
                  })
                : "Tidspunkt kommer"}
            </p>
            <p>
              Status:{" "}
              {ticket.status === "active"
                ? "Gyldig"
                : ticket.status === "checked_in"
                  ? "Sjekket inn"
                  : "Avbestilt"}
            </p>
            {ticket.status !== "cancelled" && (
              <>
                <Image
                  unoptimized
                  src={ticket.qr}
                  width={280}
                  height={280}
                  alt="Din personlige QR-billett"
                  className="max-w-full"
                />
                <p className="break-all">{ticket.ticket_number}</p>
                <a
                  download="osh-billett.png"
                  href={ticket.qr}
                  className="min-h-11 underline"
                >
                  Lagre QR-billetten på telefonen for bruk uten nett
                </a>
              </>
            )}
            {ticket.status === "active" && (
              <div className="flex flex-wrap gap-3">
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() =>
                    void run({ action: "email", ticketId: ticket.id })
                  }
                >
                  Send billett på e-post
                </button>
                <button
                  className={btn}
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Vil du avbestille billetten?"))
                      void run({ action: "cancel", ticketId: ticket.id });
                  }}
                >
                  Avbestill billett
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
      {events.map((event) => (
        <form
          key={event.id}
          className="grid gap-4 rounded-2xl bg-white p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const companyIds = form.getAll("company");
            if (!companyIds.length) {
              setMessage("Velg minst én bedrift.");
              return;
            }
            setBusy(true);
            try {
              const existing = tickets.some(
                (t) => t.event_id === event.id && t.status !== "cancelled",
              );
              const data = await act({
                action: "reserve",
                eventId: event.id,
                companyIds,
              });
              await refresh();
              if (!existing)
                await act({ action: "email", ticketId: data.ticket.id });
              setMessage(
                existing
                  ? "Interessevalgene er oppdatert."
                  : "Billetten er klar og sendt på e-post.",
              );
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Kunne ikke hente billett.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="text-2xl font-bold">{event.name}</h2>
          {!event.open && <p>Påmeldingen er ikke åpen.</p>}
          <fieldset className="grid gap-2">
            <legend className="mb-3 font-semibold">
              Hvilke bedrifter synes du er interessante? Velg minst én.
            </legend>
            {event.companies.map((company) => (
              <label
                key={company.id}
                className="flex min-h-12 items-center gap-3 rounded-lg border border-[#140249]/40 px-3"
              >
                <input
                  type="checkbox"
                  name="company"
                  value={company.id}
                  defaultChecked={event.selected.includes(company.id)}
                  className="h-5 w-5"
                />
                {company.name}
              </label>
            ))}
          </fieldset>
          <p>
            Bedriftene får kun se samlet antall interesserte. Valgene gir ikke
            samtykke til å kontakte deg.
          </p>
          <button
            className={btn}
            disabled={
              busy ||
              !event.companies.length ||
              (!event.open &&
                !tickets.some(
                  (t) => t.event_id === event.id && t.status !== "cancelled",
                ))
            }
          >
            {tickets.some(
              (t) => t.event_id === event.id && t.status !== "cancelled",
            )
              ? "Oppdater interessevalg"
              : "Hent gratis billett"}
          </button>
        </form>
      ))}
    </div>
  );
}
