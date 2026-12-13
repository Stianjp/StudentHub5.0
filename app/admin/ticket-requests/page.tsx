import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
async function decide(form: FormData) {
  "use server";
  const admin = await requireRole("admin");
  const db = createAdminSupabaseClient();
  const { error } = await db.rpc("decide_partner_ticket_request", {
    p_id: String(form.get("id")),
    p_admin_id: admin.id,
    p_approve: form.get("decision") === "approve",
  });
  if (error) throw error;
  revalidatePath("/admin/ticket-requests");
}
async function settings(form: FormData) {
  "use server";
  await requireRole("admin");
  const eventId = z.string().uuid().parse(form.get("eventId"));
  const raw = String(form.get("capacity") ?? "");
  const capacity = raw
    ? z.coerce.number().int().min(0).max(1000000).parse(raw)
    : null;
  const { error } = await createAdminSupabaseClient()
    .from("events")
    .update({
      student_registration_open: form.get("open") === "on",
      ticket_limit: capacity,
    })
    .eq("id", eventId);
  if (error) throw error;
  revalidatePath("/admin/ticket-requests");
  revalidatePath("/student/events");
}
export default async function Page() {
  await requireRole("admin");
  const db = createAdminSupabaseClient();
  const { data, error } = await db
    .from("partner_ticket_requests")
    .select("*,registration:event_companies(company:companies(name),event:events(name))")
    .order("created_at", { ascending: false });
  if (error) console.error("Loading partner ticket requests", error.code, error.message);
  const { data: events, error: eventError } = await db
    .from("events")
    .select("id,name,student_registration_open,ticket_limit")
    .order("created_at", { ascending: false });
  if (eventError) console.error("Loading ticket settings", eventError.code, eventError.message);
  type Row = {
    id: string;
    company_id: string;
    event_id: string;
    quantity: number;
    unit_price_ore: number;
    billing_reference: string;
    status: string;
    registration: { company: { name: string } | null; event: { name: string } | null } | null;
  };
  return (
    <div className="grid gap-5">
      <h1 className="text-3xl font-bold">
        Ekstra bedriftsbilletter og fakturagrunnlag
      </h1>
      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">Åpne påmelding og sett kapasitet</h2>
        {eventError && <p role="alert">Kunne ikke hente påmeldingsinnstillingene.</p>}
        {(events ?? []).map(
          (event: {
            id: string;
            name: string;
            student_registration_open?: boolean;
            ticket_limit: number | null;
          }) => (
            <form
              key={event.id}
              action={settings}
              className="grid gap-3 rounded-xl bg-white p-5 text-[#140249]"
            >
              <h3 className="font-bold">{event.name}</h3>
              <input type="hidden" name="eventId" value={event.id} />
              <label className="flex min-h-12 items-center gap-3">
                <input
                  type="checkbox"
                  name="open"
                  defaultChecked={event.student_registration_open}
                />
                Åpen studentpåmelding
              </label>
              <label>
                Maks antall aktive billetter (tomt = ubegrenset)
                <input
                  className="min-h-12 rounded border border-[#140249] p-2"
                  name="capacity"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={event.ticket_limit ?? ""}
                />
              </label>
              <button className="min-h-12 rounded bg-[#140249] p-3 text-white">
                Lagre påmeldingsinnstillinger
              </button>
            </form>
          ),
        )}
      </section>
      <p>
        Godkjenning øker kvoten én gang. Godkjente forespørsler er grunnlag for
        manuell fakturering.
      </p>
      {error && <p role="alert">Kunne ikke hente billettforespørslene.</p>}
      {((data ?? []) as Row[]).map((r) => (
        <article
          className="grid gap-3 rounded-xl bg-white p-5 text-[#140249]"
          key={r.id}
        >
          <h2 className="text-xl font-bold">
            {r.registration?.company?.name} · {r.registration?.event?.name}
          </h2>
          <p>
            {r.quantity} billetter × {r.unit_price_ore / 100} kr ={" "}
            {(r.quantity * r.unit_price_ore) / 100} kr eks. mva.
          </p>
          <p>
            Referanse: {r.billing_reference || "Ingen"} · Status: {r.status}
          </p>
          <p className="break-all">Fakturagrunnlag-ID: {r.id}</p>
          {r.status === "pending" && (
            <form action={decide} className="flex gap-4">
              <input type="hidden" name="id" value={r.id} />
              <button
                className="min-h-12 rounded-lg bg-[#140249] p-3 text-white"
                name="decision"
                value="approve"
              >
                Godkjenn tillegg
              </button>
              <button
                className="min-h-12 rounded-lg border border-[#140249] p-3"
                name="decision"
                value="reject"
              >
                Avslå
              </button>
            </form>
          )}
        </article>
      ))}
    </div>
  );
}
